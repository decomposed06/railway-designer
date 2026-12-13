<?php
declare(strict_types=1);
require_once __DIR__.'/auth-db.php';
ini_set('session.use_strict_mode','1');
ini_set('session.use_only_cookies','1');
session_name('__Host-PTDESIGNER');
session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
session_start();
header('Cache-Control: private, no-store');
function designer_uid():int {
 $uid=(int)($_SESSION['user_id']??0);
 return $uid>0 && designer_ban_status($uid)===200 ? $uid : 0;
}

const DESIGNER_REMEMBER='__Host-PTDESIGNERREMEMBER';
function designer_cookie(string $token,int $expires):void {
 setcookie(DESIGNER_REMEMBER,$token,['expires'=>$expires,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
}
function designer_hash():?string {
 $t=$_COOKIE[DESIGNER_REMEMBER]??'';
 return is_string($t)&&preg_match('/^[a-f0-9]{64}$/D',$t)?hash('sha256',$t):null;
}
function designer_revoke():bool {
 $hash=designer_hash();
 if($hash){$db=designer_auth_db();if(!$db||!@pg_query_params($db,'DELETE FROM designer.web_sessions WHERE token_hash=$1',[$hash]))return false;}
 designer_cookie('',time()-3600);unset($_COOKIE[DESIGNER_REMEMBER],$_SESSION['remember_hash']);return true;
}
function designer_remember(int $uid):bool {
 $db=designer_auth_db();if(!$db)return false;
 $token=bin2hex(random_bytes(32));$hash=hash('sha256',$token);
 if(!@pg_query_params($db,"INSERT INTO designer.web_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 days')",[$hash,$uid]))return false;
 $_SESSION['remember_hash']=$hash;designer_cookie($token,time()+2592000);
 @pg_query($db,'DELETE FROM designer.web_sessions WHERE expires_at<=now()');return true;
}
$hash=designer_hash();
if($hash){
 $db=designer_auth_db();
 $r=$db?@pg_query_params($db,'SELECT user_id FROM designer.web_sessions WHERE token_hash=$1 AND expires_at>now()',[$hash]):false;
 $row=$r?pg_fetch_assoc($r):false;$uid=(int)($row['user_id']??0);
 if($uid>0&&designer_ban_status($uid)===200){
  if((int)($_SESSION['user_id']??0)!==$uid){session_regenerate_id(true);$_SESSION['user_id']=$uid;$_SESSION['csrf']=bin2hex(random_bytes(32));}
  $_SESSION['remember_hash']=$hash;
 }else{
  if(isset($_SESSION['remember_hash']))unset($_SESSION['user_id'],$_SESSION['csrf'],$_SESSION['remember_hash']);
  if($r)designer_cookie('',time()-3600);
 }
}elseif(isset($_SESSION['remember_hash']))unset($_SESSION['user_id'],$_SESSION['csrf'],$_SESSION['remember_hash']);
