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
