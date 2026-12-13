<?php
require __DIR__.'/auth-session.php';
if($_SERVER['REQUEST_METHOD']!=='POST'||!isset($_SESSION['csrf'])||!hash_equals($_SESSION['csrf'],$_POST['csrf']??'')){http_response_code(403);exit;}
if(!designer_revoke()){http_response_code(503);exit('Nie udało się wylogować. Spróbuj ponownie.');}
$_SESSION=[];session_destroy();setcookie(session_name(),'', ['expires'=>time()-3600,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);header('Location: /simulation/',true,303);
