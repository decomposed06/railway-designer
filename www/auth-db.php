<?php
declare(strict_types=1);
// Reuse the main Phototrans configuration, as coords2.php does.
function designer_auth_db() {
    static $db=null;
    if($db) return $db;
    try {
        $pt_throw_db_error=true;
        require '/opt/transport/phototrans.eu/www/config/config.php';
        if(empty($connection)) require '/opt/transport/phototrans.eu/www/includes/connect.php';
        return $db=$connection??null;
    } catch(Throwable $e) { error_log('Maps database connection failed'); return null; }
}
function designer_ban_status(int $uid): int {
    try {
        if(!($db=designer_auth_db())) return 503;
        $r=@pg_query_params($db,'SELECT 1 FROM fotogaleria_banlist WHERE ban_userid=$1 AND (ban_end>extract(epoch from now()) OR ban_end=0) LIMIT 1',[$uid]);
        if(!$r) return 503;
        return pg_num_rows($r)>0 ? 403 : 200;
    } catch(Throwable $e) { return 503; }
}
