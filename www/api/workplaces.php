<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$d=dirname(__DIR__,2).'/data/walbrzych/';
function fail($status,$msg){http_response_code($status);echo json_encode(['error'=>$msg]);exit;}
if($_SERVER['REQUEST_METHOD']==='GET'){
 if(!is_readable($d.'workplaces.geojson'))fail(404,'Brak modelu zatrudnienia');
 $model=json_decode(file_get_contents($d.'workplaces.geojson'),true);
 $over=is_file($d.'workplace-overrides.json')?json_decode(file_get_contents($d.'workplace-overrides.json'),true):[];
 $sum=0;
 foreach($model['features'] as &$f){if(isset($over[$f['id']])){$f['properties']=array_merge($f['properties'],$over[$f['id']],['estimated'=>false]);}$sum+=$f['properties']['employees'];}unset($f);
 $model['metadata']['employees']=$sum;echo json_encode($model);exit;
}
if($_SERVER['REQUEST_METHOD']!=='POST')fail(405,'Method not allowed');
// Require web-server authenticated editor; never allow anonymous writes.
require dirname(__DIR__).'/auth-session.php';
$uid=designer_uid();if(!$uid)fail(403,'Zaloguj się do Phototrans.eu');
if(empty($_SESSION['csrf'])||!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))fail(403,'Nieprawidłowy token CSRF');
session_write_close();
if(($_SERVER['HTTP_X_REQUESTED_WITH']??'')!=='WorkplaceEditor')fail(403,'Invalid request');
$x=json_decode(file_get_contents('php://input'),true);
if(!is_array($x)||!preg_match('~^(node|way|relation)/[0-9]+$~D',$x['id']??'')||!is_int($x['employees']??null)||$x['employees']<0||$x['employees']>100000)fail(400,'Nieprawidłowe dane');
$shifts=$x['shifts']??null;
if(!is_array($shifts)||count($shifts)>24||!count($shifts))fail(400,'Nieprawidłowe zmiany');
foreach($shifts as $s)if(!is_string($s)||!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$s))fail(400,'Nieprawidłowa godzina');
$model=json_decode(file_get_contents($d.'workplaces.geojson'),true);$found=false;
foreach($model['features'] as $f)if($f['id']===$x['id']){$found=true;break;}
if(!$found)fail(404,'Nieznany obiekt');
$lock=fopen($d.'workplace-overrides.lock','c');if(!$lock||!flock($lock,LOCK_EX))fail(500,'Brak dostępu do zapisu');
$p=$d.'workplace-overrides.json';$over=is_file($p)?json_decode(file_get_contents($p),true):[];
if(!is_array($over))fail(500,'Uszkodzony plik korekt');
$extra=[];$prev=$over[$x['id']]??[];
if(array_key_exists('shiftWorkers',$x)){
 $counts=$x['shiftWorkers'];if($counts!==null){if(!is_array($counts)||array_values($counts)!==$counts||count($counts)!==count($shifts)||count(array_unique($shifts))!==count($shifts))fail(400,'Nieprawidłowe liczebności zmian');foreach($counts as $c)if(!is_int($c)||$c<0||$c>100000)fail(400,'Nieprawidłowa liczebność zmiany');if(array_sum($counts)!==$x['employees'])fail(400,'Suma zmian musi odpowiadać liczbie pracowników');}
 $extra['shiftWorkers']=$counts;
}elseif(($prev['employees']??null)!==$x['employees']||($prev['shifts']??null)!==array_values(array_unique($shifts)))$extra['shiftWorkers']=null;
if(array_key_exists('transitShare',$x)){$share=$x['transitShare'];if($share!==null&&(!(is_int($share)||is_float($share))||!is_finite((float)$share)||$share<0||$share>100))fail(400,'Udział komunikacji musi wynosić 0–100%');$extra['transitShare']=$share;}
$over[$x['id']]=array_merge($over[$x['id']]??[],['employees'=>$x['employees'],'shifts'=>array_values(array_unique($shifts)),'source'=>'Korekta ręczna','edited_by'=>$uid,'year'=>(int)date('Y')],$extra);
if(array_key_exists('students',$x)){
 $n=$x['students'];$orig=$x['studentOrigins']??[];
 if(($n!==null&&(!is_int($n)||$n<0||$n>100000))||!is_array($orig)||count($orig)>200)fail(400,'Nieprawidłowi uczniowie');
 $total=0;foreach($orig as $o){if(!is_array($o)||!is_numeric($o['lat']??null)||!is_numeric($o['lon']??null)||!is_numeric($o['radius']??null)||abs($o['lat'])>90||abs($o['lon'])>180||$o['radius']<=0||$o['radius']>100||!is_int($o['count']??null)||$o['count']<0)fail(400,'Nieprawidłowy rejon');$total+=$o['count'];}
 if($n!==null&&$total>$n)fail(400,'Suma rejonów przekracza liczbę uczniów');
 $over[$x['id']]['students']=$n;$over[$x['id']]['studentOrigins']=$orig;
}
if(array_key_exists('children',$x)){
 $n=$x['children'];$orig=$x['childOrigins']??[];
 if(($n!==null&&(!is_int($n)||$n<0||$n>100000))||!is_array($orig)||count($orig)>200)fail(400,'Nieprawidłowa liczba dzieci lub rejonów');
 $total=0;foreach($orig as $o){if(!is_array($o)||!is_numeric($o['lat']??null)||!is_numeric($o['lon']??null)||!is_numeric($o['radius']??null)||abs($o['lat'])>90||abs($o['lon'])>180||$o['radius']<=0||$o['radius']>100||!is_int($o['count']??null)||$o['count']<0||$o['count']>100000)fail(400,'Nieprawidłowy rejon dzieci');$total+=$o['count'];}
 if($n!==null&&$total>$n)fail(400,'Suma rejonów przekracza liczbę dzieci');
 $over[$x['id']]['children']=$n;$over[$x['id']]['childOrigins']=$orig;
}
$tmp=tempnam($d,'override-');if(!$tmp||file_put_contents($tmp,json_encode($over,JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE))===false||!rename($tmp,$p))fail(500,'Nie udało się zapisać');
flock($lock,LOCK_UN);fclose($lock);echo json_encode(['ok'=>true,'properties'=>$over[$x['id']]]);
