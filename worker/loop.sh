#!/usr/bin/env bash
# Ejecuta el worker cada LOOP_INTERVAL_MIN minutos mientras el mercado de EE. UU. esté abierto,
# guardando el estado en main tras cada ciclo. Pensado para GitHub Actions (máx. 6 h por trabajo).
#
# Variables:
#   LOOP_MODE          loop (por defecto) | once
#   LOOP_INTERVAL_MIN  minutos entre ciclos (por defecto 15: 25 empresas x 26 ciclos = 650 consultas/día)
#   LOOP_MAX_MIN       minutos máximos del bucle antes de ceder el turno (por defecto 340)
#   LOOP_WAIT_OPEN_MIN si falta menos que esto para la apertura, espera (por defecto 45)
set -uo pipefail

MODE="${LOOP_MODE:-loop}"
INTERVAL_MIN="${LOOP_INTERVAL_MIN:-15}"
INTERVAL_SEC="${LOOP_INTERVAL_SEC:-$((INTERVAL_MIN * 60))}"
MAX_MIN="${LOOP_MAX_MIN:-340}"
WAIT_OPEN_MIN="${LOOP_WAIT_OPEN_MIN:-45}"
START=$(date +%s)

git config user.name "IslaritosFinantials Bot"
git config user.email "bot@islaritosfinantials.local"

save_state() {
  git add state.json logs.json worker/data/ 2>/dev/null || true
  if git diff --cached --quiet; then
    echo "Sin cambios en datos persistentes"
    return 0
  fi
  git commit -q -m "chore(worker): automated market scan & state update"
  # Si otro proceso subió cambios, se rebasa; en conflicto en los datos gana este ciclo (-X theirs).
  for i in 1 2 3 4; do
    if git pull -q --rebase --autostash -X theirs origin main && git push -q origin main; then
      echo "Estado subido a main"
      return 0
    fi
    git rebase --abort 2>/dev/null || true
    sleep $((i * 5))
  done
  echo "::warning::No se pudo subir el estado tras 4 intentos"
  return 1
}

run_cycle() {
  echo "::group::Ciclo $(date -u +%H:%M:%S) UTC"
  # Traer cambios de main (p. ej. ajustes subidos a mano) antes de cada ciclo
  git pull -q --rebase --autostash -X theirs origin main || git rebase --abort 2>/dev/null || true
  # Si el PC de casa está operando (worker/pc-loop.mjs), GitHub Actions queda de respaldo y no opera
  if ! node worker/runner-lock.mjs check; then
    echo "::endgroup::"
    return 0
  fi
  node worker/run.js || echo "::warning::El worker terminó con error en este ciclo"
  save_state || true
  echo "::endgroup::"
}

if [ "$MODE" = "once" ]; then
  run_cycle
  exit 0
fi

# Si se lanza poco antes de la apertura, esperar a que abra
read -r status mins <<<"$(node worker/market-clock.js)"
if [ "$status" = "closed" ]; then
  if [ "$mins" -gt 0 ] && [ "$mins" -le "$WAIT_OPEN_MIN" ]; then
    echo "Mercado cerrado; abre en $mins min. Esperando..."
    sleep $((mins * 60 + 30))
  else
    echo "Mercado cerrado y sin apertura próxima: nada que hacer."
    exit 0
  fi
fi

while true; do
  read -r status mins <<<"$(node worker/market-clock.js)"
  if [ "$status" != "open" ]; then
    echo "Mercado cerrado: fin del bucle."
    break
  fi

  cycle_start=$(date +%s)
  run_cycle

  elapsed=$(( ($(date +%s) - START) / 60 ))
  if [ "$elapsed" -ge "$MAX_MIN" ]; then
    echo "Límite de $MAX_MIN min alcanzado: se cede el turno a la siguiente ejecución programada."
    break
  fi

  # Dormir hasta el siguiente ciclo, descontando lo que ya tardó este
  wait_s=$(( INTERVAL_SEC - ($(date +%s) - cycle_start) ))
  [ "$wait_s" -lt 30 ] && wait_s=30
  sleep "$wait_s"
done
