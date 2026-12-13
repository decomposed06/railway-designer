<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require_once dirname(__DIR__).'/www/auth-db.php';
$db=designer_auth_db();
if (!$db) { fwrite(STDERR,"Brak połączenia z bazą Phototrans.\n"); exit(1); }
$sql=file_get_contents(__DIR__.'/001_web_sessions.sql');
if ($sql===false) { fwrite(STDERR,"Brak pliku migracji.\n"); exit(1); }
if (!pg_query($db,'BEGIN')) exit(1);
if (!pg_query($db,$sql)) {
    fwrite(STDERR,pg_last_error($db)."\n");
    pg_query($db,'ROLLBACK');
    exit(1);
}
if (!pg_query($db,'COMMIT')) exit(1);
$r=pg_query($db,'SELECT current_user, current_database()');
$row=pg_fetch_row($r);
echo "OK: designer.web_sessions; baza: ".$row[1]."; użytkownik: ".$row[0]."\n";
