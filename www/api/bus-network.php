<?php
require dirname(__DIR__).'/auth-session.php';
header('Content-Type: application/json; charset=utf-8');
function failnet($code,$msg){http_response_code($code);echo json_encode(['error'=>$msg]);exit;}
$uid=designer_uid();$method=$_SERVER['REQUEST_METHOD'];
if($method==='POST'){
 if(!$uid)failnet(401,'Brak aktywnej sesji użytkownika');
 if(empty($_SESSION['csrf']))failnet(403,'Brak tokenu CSRF w sesji');
 if(empty($_SERVER['HTTP_X_CSRF_TOKEN']))failnet(403,'Brak nagłówka X-CSRF-Token');
 if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']))failnet(403,'Niezgodny token CSRF');
}
session_write_close();
$db=designer_auth_db();if(!$db)failnet(503,'Brak bazy danych');
function nq($sql,$args=[]){global $db;$r=@pg_query_params($db,$sql,$args);if(!$r)failnet(503,'Błąd bazy sieci');return $r;}
if($method==='GET'){
$r=$uid?nq('SELECT revision,lines FROM designer.bus_network_versions WHERE user_id=$1 ORDER BY revision DESC LIMIT 1',[$uid]):nq('SELECT revision,lines FROM designer.bus_network_versions WHERE published ORDER BY created_at DESC LIMIT 1');
$row=pg_fetch_assoc($r);echo json_encode($row?['revision'=>(int)$row['revision'],'lines'=>json_decode($row['lines'])]:['revision'=>0,'lines'=>null]);exit;}
if($method!=='POST')failnet(405,'Method not allowed');
$raw=file_get_contents('php://input',false,null,0,32000001);if(strlen($raw)>32000000)failnet(413,'Sieć za duża');
$x=json_decode($raw,true);if(!is_array($x)||!is_int($x['revision']??null)||(!isset($x['append'])&&!isset($x['patch'])&&(!is_array($x['lines']??null)||!array_is_list($x['lines']))))failnet(400,'Nieprawidłowa sieć');
$append=isset($x['append']);if($append&&(!is_array($x['append'])||!array_is_list($x['append'])||!count($x['append'])||isset($x['patch'])||!empty($x['published'])))failnet(400,'Nieprawidłowe dodawanie linii');
$patch=isset($x['patch']);if($patch&&(!is_array($x['patch'])||!count($x['patch'])||!empty($x['published'])))failnet(400,'Nieprawidłowa aktualizacja');
foreach(($append?$x['append']:($patch?$x['patch']:$x['lines'])) as $l){if(!is_array($l)||!isset($l['name'],$l['path'])||!is_array($l['path'])||count($l['path'])<2)failnet(400,'Nieprawidłowa linia');}
nq('BEGIN');nq('SELECT pg_advisory_xact_lock(83421,$1)',[$uid]);
$row=pg_fetch_assoc(nq('SELECT COALESCE(max(revision),0) AS rev FROM designer.bus_network_versions WHERE user_id=$1',[$uid]));
$rev=(int)$row['rev'];if($rev!==$x['revision']){nq('ROLLBACK');failnet(409,'Sieć zmieniona na innym komputerze. Zachowaj lokalną kopię i odśwież stronę.');}
if($append){
 if(!$rev){nq('ROLLBACK');failnet(409,'Brak zapisanej sieci');}
 nq('INSERT INTO designer.bus_network_versions(user_id,revision,lines,published) SELECT $1,$2,lines || $3::jsonb,false FROM designer.bus_network_versions WHERE user_id=$1 AND revision=$4',[$uid,$rev+1,json_encode($x['append']),$rev]);nq('COMMIT');echo json_encode(['revision'=>$rev+1]);exit;
}
if($patch){
 $row=pg_fetch_assoc(nq('SELECT jsonb_array_length(lines) AS n FROM designer.bus_network_versions WHERE user_id=$1 AND revision=$2',[$uid,$rev]));
 foreach($x['patch'] as $i=>$l){if(!is_int($i)||$i<0||$i>=(int)($row['n']??0)){nq('ROLLBACK');failnet(400,'Nieprawidłowy indeks linii');}}
 nq('INSERT INTO designer.bus_network_versions(user_id,revision,lines,published) SELECT $1,$2,jsonb_agg(COALESCE($3::jsonb->((a.ord-1)::text),a.line) ORDER BY a.ord),false FROM designer.bus_network_versions v CROSS JOIN LATERAL jsonb_array_elements(v.lines) WITH ORDINALITY a(line,ord) WHERE v.user_id=$1 AND v.revision=$4',[$uid,$rev+1,json_encode((object)$x['patch']),$rev]);nq('COMMIT');echo json_encode(['revision'=>$rev+1]);exit;
}
if(!$rev&&!count($x['lines'])){nq('ROLLBACK');echo json_encode(['revision'=>0]);exit;}
nq('INSERT INTO designer.bus_network_versions(user_id,revision,lines,published) VALUES($1,$2,$3::jsonb,$4)',[$uid,$rev+1,json_encode($x['lines']),!empty($x['published'])?'true':'false']);nq('COMMIT');echo json_encode(['revision'=>$rev+1]);
