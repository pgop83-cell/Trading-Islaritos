' Lanza run-bot.cmd sin ventana. install.ps1 copia este archivo a la carpeta Inicio de Windows.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
cmd = "__RUN_BOT__"
If Not fso.FileExists(cmd) Then cmd = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), "run-bot.cmd")
sh.Run """" & cmd & """", 0, False
