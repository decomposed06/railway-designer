<?php
require __DIR__.'/auth-session.php';
$site=getenv('DESIGNER_AUTH_SITE') ?: '24';
if(!$site||!ctype_digit($site)||in_array($site,['0','1','2','23'],true)){http_response_code(503);exit('Ustaw DESIGNER_AUTH_SITE na osobny numer serwisu w centralnym auth Phototrans.');}
$ref='/simulation/?login_state='.bin2hex(random_bytes(24));
$_SESSION['login_ref']=$ref;$_SESSION['login_until']=time()+600;
?><!doctype html><html lang="pl"><meta charset="utf-8"><title>Phototrans Designer – logowanie</title><h1>Zaloguj do Phototrans Designer</h1><form method="post" action="https://auth.phototrans.eu/auth.php"><input type="hidden" name="site" value="<?=htmlspecialchars($site,ENT_QUOTES)?>"><input type="hidden" name="ref" value="<?=htmlspecialchars(base64_encode($ref),ENT_QUOTES)?>"><label>Login <input name="login" autocomplete="username" required></label><label>Hasło <input type="password" name="haslo" autocomplete="current-password" required></label><label style="display:block;margin:12px 0"><input type="checkbox" id="remember" checked> Zapamiętaj mnie na 30 dni</label><button>Zaloguj</button></form><script>document.querySelector('form').addEventListener('submit',()=>{document.cookie='__Host-PTDESIGNERPREF='+(document.getElementById('remember').checked?'1':'0')+'; Path=/; Max-Age=600; Secure; SameSite=Lax';});</script></html>
