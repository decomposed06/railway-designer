<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$d=dirname(__DIR__,2).'/data/walbrzych/';
$p=$d.'manual-generators.json';
function mgfail($status,$msg){http_response_code($status);echo json_encode(['error'=>$msg]);exit;}
function mgread($p){$v=is_file($p)?json_decode(file_get_contents($p),true):[];if(!is_array($v))mgfail(500,'Uszkodzony plik generatorów');return $v;}
if($_SERVER['REQUEST_METHOD']==='GET'){echo json_encode(array_values(mgread($p)));exit;}
if($_SERVER['REQUEST_METHOD']!=='POST')mgfail(405,'Method not allowed');
require dirname(__DIR__).'/auth-session.php';
if(!designer_uid()||empty($_SESSION['csrf'])||!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))mgfail(403,'Zaloguj się ponownie');
session_write_close();
$x=json_decode(file_get_contents('php://input'),true);
if(!is_array($x))mgfail(400,'Nieprawidłowe dane');
$id=$x['id']??bin2hex(random_bytes(16));
if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id))mgfail(400,'Nieprawidłowe ID');
$lock=fopen($d.'manual-generators.lock','c');if(!$lock||!flock($lock,LOCK_EX))mgfail(500,'Brak dostępu do zapisu');
$v=mgread($p);
if(($x['delete']??false)===true){unset($v[$id]);}else{
$name=$x['name']??null;$kind=$x['kind']??null;$lat=$x['lat']??null;$lon=$x['lon']??null;
if(!is_string($name)||trim($name)===''||strlen($name)>300||!in_array($kind,['children_home','care_home','boarding','care','other','factory','housing','office','mall','school','kindergarten','hospital'],true)||!is_numeric($lat)||!is_numeric($lon)||$lat<49||$lat>52||$lon<14||$lon>19)mgfail(400,'Nieprawidłowy obiekt');
foreach(['residents','employees'] as $k)if(!is_int($x[$k]??null)||$x[$k]<0||$x[$k]>100000)mgfail(400,'Nieprawidłowa liczba osób');
$students=$x['students']??0;if(!is_int($students)||$students<0||$students>100000)mgfail(400,'Nieprawidłowa liczba uczniów');
$origins=$x['studentOrigins']??[];if(!is_array($origins)||count($origins)>100)mgfail(400,'Nieprawidłowe rejony');foreach($origins as $o){if(!is_array($o)||!is_numeric($o['lat']??null)||!is_numeric($o['lon']??null)||!is_numeric($o['radius']??null)||$o['radius']<=0||$o['radius']>30||!is_int($o['count']??null)||$o['count']<1||$o['count']>100000)mgfail(400,'Nieprawidłowy rejon uczniów');}if(array_sum(array_column($origins,'count'))>$students)mgfail(400,'Rejony przekraczają liczbę uczniów');
$children=$x['children']??null;$childOrigins=$x['childOrigins']??[];
if(($children!==null&&(!is_int($children)||$children<0||$children>100000))||!is_array($childOrigins)||count($childOrigins)>100)mgfail(400,'Nieprawidłowe dzieci lub rejony');
$total=0;foreach($childOrigins as $o){if(!is_array($o)||!is_numeric($o['lat']??null)||!is_numeric($o['lon']??null)||!is_numeric($o['radius']??null)||abs($o['lat'])>90||abs($o['lon'])>180||$o['radius']<=0||$o['radius']>100||!is_int($o['count']??null)||$o['count']<0||$o['count']>100000)mgfail(400,'Nieprawidłowy rejon dzieci');$total+=$o['count'];}
if($children!==null&&$total>$children)mgfail(400,'Suma rejonów przekracza liczbę dzieci');
$shifts=$x['shifts']??null;if(!is_array($shifts)||!count($shifts)||count($shifts)>24)mgfail(400,'Nieprawidłowe zmiany');
foreach($shifts as $z)if(!is_string($z)||!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$z))mgfail(400,'Nieprawidłowa godzina');
$prev=$v[$id]??[];
$counts=array_key_exists('shiftWorkers',$x)?$x['shiftWorkers']:((($prev['employees']??null)===$x['employees']&&($prev['shifts']??null)===array_values(array_unique($shifts)))?($prev['shiftWorkers']??null):null);
if($counts!==null){if(!is_array($counts)||array_values($counts)!==$counts||count($counts)!==count($shifts)||count(array_unique($shifts))!==count($shifts))mgfail(400,'Nieprawidłowe liczebności zmian');foreach($counts as $c)if(!is_int($c)||$c<0||$c>100000)mgfail(400,'Nieprawidłowa liczebność zmiany');if(array_sum($counts)!==$x['employees'])mgfail(400,'Suma zmian musi odpowiadać liczbie pracowników');}
$share=array_key_exists('transitShare',$x)?$x['transitShare']:($prev['transitShare']??null);
if($share!==null&&(!(is_int($share)||is_float($share))||!is_finite((float)$share)||$share<0||$share>100))mgfail(400,'Udział komunikacji musi wynosić 0–100%');
$v[$id]=['id'=>$id,'name'=>trim($name),'kind'=>$kind,'lat'=>(float)$lat,'lon'=>(float)$lon,'residents'=>$x['residents'],'employees'=>$x['employees'],'students'=>$students,'studentOrigins'=>$origins,'children'=>$children,'childOrigins'=>$childOrigins,'shifts'=>array_values(array_unique($shifts)),'shiftWorkers'=>$counts,'transitShare'=>$share,'planned'=>($x['planned']??false)===true,'enabled'=>($x['enabled']??true)===true];
}
$tmp=tempnam($d,'generator-');if(!$tmp||file_put_contents($tmp,json_encode($v,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT))===false||!rename($tmp,$p))mgfail(500,'Błąd zapisu');
flock($lock,LOCK_UN);fclose($lock);echo json_encode(array_values($v));
