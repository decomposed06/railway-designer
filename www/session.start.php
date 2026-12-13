<?php
require __DIR__.'/auth-session.php';
header('Referrer-Policy: no-referrer');
if($_SERVER['REQUEST_METHOD']!=='GET'||($_SESSION['login_until']??0)<time()||empty($_SESSION['login_ref'])){http_response_code(403);exit('Rozpocznij logowanie ponownie.');}
$id=$_SERVER['QUERY_STRING']??'';
if(!preg_match('/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/D',$id)){http_response_code(400);exit;}
$db=designer_auth_db();if(!$db){http_response_code(503);exit;}
$r=pg_query_params($db,'DELETE FROM auth WHERE id=$1 AND reference=$2 AND action_time BETWEEN $3::bigint-30 AND $3::bigint+5 RETURNING user_id',[$id,base64_encode($_SESSION['login_ref']),time()]);
$row=$r?pg_fetch_assoc($r):false;$uid=(int)($row['user_id']??0);
if(!$uid||designer_ban_status($uid)!==200){http_response_code(403);exit('Logowanie odrzucone.');}
$remember=($_COOKIE['__Host-PTDESIGNERPREF']??'')==='1';
setcookie('__Host-PTDESIGNERPREF','',['expires'=>time()-3600,'path'=>'/','secure'=>true,'samesite'=>'Lax']);
if(!designer_revoke()){http_response_code(503);exit('Nie udało się unieważnić poprzedniego tokenu.');}
session_regenerate_id(true);$_SESSION=['user_id'=>$uid,'csrf'=>bin2hex(random_bytes(32))];
if($remember&&!designer_remember($uid))error_log('Designer persistent login failed');
header('Location: /simulation/',true,303);
