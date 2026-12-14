<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require_once dirname(__DIR__).'/www/auth-db.php';
$db=designer_auth_db();
if (!$db) { fwrite(STDERR,"Brak połączenia z PostgreSQL.\n"); exit(1); }
function query($db,string $sql) {
    $r=@pg_query($db,$sql);
    if (!$r) throw new RuntimeException(pg_last_error($db));
    return $r;
}
try {
    $row=pg_fetch_assoc(query($db,'SELECT current_database() AS db, current_user AS role'));
    if (!in_array($row['db'],['transport','transport_main'],true)) throw new RuntimeException('Nieprawidłowa baza: '.$row['db']);
    $role=$argv[1]??$row['role'];
    $quoted=pg_escape_identifier($db,$role);
    $sql=file_get_contents(__DIR__.'/bus-network.sql');
    if ($sql===false) throw new RuntimeException('Brak bus-network.sql');
    query($db,'BEGIN');
    query($db,'CREATE SCHEMA IF NOT EXISTS designer');
    query($db,$sql);
    query($db,'GRANT USAGE ON SCHEMA designer TO '.$quoted);
    query($db,'GRANT SELECT, INSERT ON TABLE designer.bus_network_versions TO '.$quoted);
    query($db,'GRANT SELECT, INSERT, UPDATE ON TABLE designer.bus_simulation_state TO '.$quoted);
    query($db,'COMMIT');
    echo "Migracja zakończona. Baza: ".$row['db']."; rola aplikacji: ".$role."\n";
} catch (Throwable $e) {
    @pg_query($db,'ROLLBACK');
    fwrite(STDERR,"Migracja nie powiodła się: ".$e->getMessage()."\n");
    exit(1);
}
