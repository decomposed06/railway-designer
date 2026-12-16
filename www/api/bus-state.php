<?php
require dirname(__DIR__).'/auth-session.php';
header('Content-Type: application/json; charset=utf-8');
function bs_fail($code,$msg){http_response_code($code);echo json_encode(['error'=>$msg]);exit;}
$uid=designer_uid();$method=$_SERVER['REQUEST_METHOD'];$kind=$_GET['kind']??'';
if(!in_array($kind,['demand','settings','unserved'],true))bs_fail(400,'Nieprawidłowy typ danych');
if(!$uid)bs_fail(403,'Zaloguj się');
if($method==='POST'&&(empty($_SESSION['csrf'])||!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??'')))bs_fail(403,'Brak uprawnień');
session_write_close();$db=designer_auth_db();if(!$db)bs_fail(503,'Brak bazy');
function bs_query($sql,$args){global $db;$r=@pg_query_params($db,$sql,$args);if(!$r)bs_fail(503,'Błąd bazy symulacji');return $r;}
if($method==='GET'){$row=pg_fetch_assoc(bs_query('SELECT revision,payload FROM designer.bus_simulation_state WHERE user_id=$1 AND kind=$2',[$uid,$kind]));echo $row?'{"revision":'.(int)$row['revision'].',"payload":'.$row['payload'].'}':'{"revision":0,"payload":null}';exit;}
if($method!=='POST')bs_fail(405,'Method not allowed');
$raw=file_get_contents('php://input',false,null,0,100000001);if(strlen($raw)>100000000)bs_fail(413,'Za duży zapis');
$x=json_decode($raw,true);if(!is_array($x)||!is_int($x['revision']??null)||!is_array($x['payload']??null))bs_fail(400,'Nieprawidłowy zapis');
if($kind==='demand'&&(!is_array($x['payload']['flows']??null)||!is_array($x['payload']['residentialHubs']??null)))bs_fail(400,'Nieprawidłowe potoki');
$p=json_encode($x['payload']);$rev=$x['revision'];
$r=$rev===0?bs_query('INSERT INTO designer.bus_simulation_state(user_id,kind,payload) VALUES($1,$2,$3::jsonb) ON CONFLICT DO NOTHING RETURNING revision',[$uid,$kind,$p]):bs_query('UPDATE designer.bus_simulation_state SET payload=$3::jsonb,revision=revision+1,updated_at=now() WHERE user_id=$1 AND kind=$2 AND revision=$4 RETURNING revision',[$uid,$kind,$p,$rev]);
$row=pg_fetch_assoc($r);if(!$row)bs_fail(409,'Dane zmieniono na innym komputerze. Odśwież stronę.');
echo json_encode(['revision'=>(int)$row['revision']]);
