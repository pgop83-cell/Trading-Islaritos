' Ejecuta una pasada del vigilante (worker\pc-watchdog.mjs) sin ventana. Lo lanza el Programador de tareas.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName)))
sh.CurrentDirectory = root
sh.Run "node """ & fso.BuildPath(root, "worker\pc-watchdog.mjs") & """", 0, True
