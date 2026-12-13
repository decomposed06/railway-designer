<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$d=dirname(__DIR__,2).'/data/walbrzych/';
function fail($status,$msg){http_response_code($status);echo json_encode(['error'=>$msg]);exit;}
function load_json($p){$v=json_decode(file_get_contents($p),true);if(!is_array($v))fail(500,'Uszkodzony plik danych');return $v;}
$method=$_SERVER['REQUEST_METHOD'];
if(!in_array($method,['GET','POST'],true))fail(405,'Method not allowed');
if($method==='POST'){
 require dirname(__DIR__).'/auth-session.php';
 $uid=designer_uid();if(!$uid)fail(403,'Zaloguj się do Phototrans.eu');
 if(empty($_SESSION['csrf'])||!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))fail(403,'Nieprawidłowy token CSRF');
 session_write_close();
 $x=json_decode(file_get_contents('php://input'),true);
 $bulk=is_array($x)&&array_key_exists('ids',$x);
 if($bulk){
 if(!is_array($x['ids'])||count($x['ids'])<1||count($x['ids'])>5000||!is_int($x['residents']??null)||$x['residents']<0||$x['residents']>100000)fail(400,'Nieprawidłowe dane masowej edycji');
 foreach($x['ids'] as $id)if(!is_string($id)||!preg_match('~^(way|relation)/[0-9]+$~D',$id))fail(400,'Nieprawidłowy identyfikator');
 $ids=array_fill_keys($x['ids'],true);
 }else if(!is_array($x)||!is_string($x['id']??null)||!preg_match('~^(way|relation)/[0-9]+$~D',$x['id'])||!array_key_exists('residents',$x)||($x['residents']!==null&&(!is_int($x['residents'])||$x['residents']<0||$x['residents']>100000)))fail(400,'Nieprawidłowe dane');
}
if($method==='POST' && array_key_exists('levels',$x) && $x['levels']!==null && (!is_int($x['levels'])||$x['levels']<1||$x['levels']>80))fail(400,'Nieprawidłowa liczba kondygnacji');
$cfg=load_json(dirname(__DIR__,2).'/config/population.json');
$types=array_merge(array_keys($cfg['levels']),['tenement','nonresidential']);
if($method==='POST' && isset($x['kind']) && !in_array($x['kind'],$types,true))fail(400,'Nieprawidłowy rodzaj budynku');
if(!is_readable($d.'population.geojson'))fail(404,'Uruchom importer populacji');
$model=load_json($d.'population.geojson');
$p=$d.'population-overrides.json';
if($method==='POST'){
 if($bulk){$found=[];foreach($model['features'] as $f)if(isset($ids[$f['id']]))$found[$f['id']]=true;if(count($found)!==count($ids))fail(404,'Nieznany budynek');}else{
 $base=null;foreach($model['features'] as $f)if($f['id']===$x['id']){$base=$f['properties']['residents'];break;}
 if($base===null)fail(404,'Nieznany budynek');}
 $lock=fopen($d.'population-overrides.lock','c');if(!$lock||!flock($lock,LOCK_EX))fail(500,'Brak dostępu do zapisu');
}
$over=is_file($p)?load_json($p):[];
if($method==='POST'){
 if($bulk){foreach($ids as $id=>$_){if(($over[$id]['kind']??null)==='nonresidential')fail(400,'Zaznaczono budynek niemieszkalny: '.$id);$over[$id]=array_merge($over[$id]??[],['residents'=>$x['residents'],'edited_by'=>$uid,'edited_at'=>gmdate('c')]);}}else if($x['residents']===null && ($x['levels']??null)===null && ($x['kind']??null)===null)unset($over[$x['id']]);
 else $over[$x['id']]=['residents'=>$x['residents'],'levels'=>$x['levels']??null,'kind'=>$x['kind']??null,'edited_by'=>$uid,'edited_at'=>gmdate('c')];
 $tmp=tempnam($d,'pop-');if(!$tmp||file_put_contents($tmp,json_encode((object)$over,JSON_PRETTY_PRINT))===false||!rename($tmp,$p))fail(500,'Nie udało się zapisać');
 flock($lock,LOCK_UN);fclose($lock);
}
$sum=0;$groups=[];$corrected=0;
$baseWeights=[];
foreach($model['features'] as $f){$v=$f['properties'];$k=$v['tags']['building']??'yes';$code=$v['municipality'];$baseWeights[$code]=($baseWeights[$code]??0)+$v['area']*$v['levels']*($cfg['weights'][$k]??1);}
$densities=[];
foreach($model['metadata']['municipalities'] as $m)$densities[$m['code']]=$m['population']/max(1,$baseWeights[$m['code']]??0);
foreach($model['features'] as &$f){
 $v=&$f['properties'];$v['estimated_residents']=$v['residents'];$v['estimated_levels']=$v['levels'];$v['estimated_kind']=$v['tags']['building']??'yes';$v['kind']=$v['estimated_kind'];$v['manual']=isset($over[$f['id']]);
 if($v['manual']){
 $o=$over[$f['id']];$v['levels']=$o['levels']??$v['levels'];
 $v['kind']=$o['kind']??$v['estimated_kind'];
 $weight=$v['kind']==='nonresidential'?0:($cfg['weights'][$v['kind']]??1);
 $v['residents']=$v['kind']==='nonresidential'?0:($o['residents']??(int)round($v['area']*$v['levels']*$weight*($densities[$v['municipality']]??0)));
 $v['manual_residents']=isset($o['residents']);$corrected++;
 }
 if($method==='POST'){if($bulk&&isset($ids[$f['id']]))$savedBulk[$f['id']]=$v;elseif(!$bulk&&$f['id']===$x['id'])$saved=$v;}
 $sum+=$v['residents'];$groups[$v['municipality']]=($groups[$v['municipality']]??0)+$v['residents'];unset($v);
}unset($f);
$model['metadata']['densities']=$densities;$model['metadata']['weights']=$cfg['weights'];
$model['metadata']['model_population']=$sum;$model['metadata']['corrected_buildings']=$corrected;
foreach($model['metadata']['municipalities'] as &$m)$m['allocated']=$groups[$m['code']]??0;unset($m);
if($method==='POST'&&$bulk){echo json_encode(['ok'=>true,'buildings'=>$savedBulk,'model_population'=>$sum,'corrected_buildings'=>$corrected]);exit;}
if($method==='POST'){echo json_encode(['ok'=>true,'residents'=>$saved['residents'],'levels'=>$saved['levels'],'kind'=>$saved['kind'],'manual'=>$saved['manual'],'manual_residents'=>$saved['manual_residents']??false,'model_population'=>$sum,'corrected_buildings'=>$corrected]);exit;}
echo json_encode($model);
