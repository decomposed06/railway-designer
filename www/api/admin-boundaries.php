<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$dir=dirname(__DIR__,2).'/data/walbrzych';
$path=$dir.'/admin-boundaries.geojson';
if(!is_readable($path)){
 echo json_encode(['type'=>'FeatureCollection','features'=>[],'metadata'=>['available'=>false]]);
 exit;
}
$data=json_decode(file_get_contents($path),true);
if(!is_array($data)||!is_array($data['features']??null)){
 http_response_code(503);echo json_encode(['error'=>'Nieprawidłowy plik granic administracyjnych']);exit;
}
// Optional local configuration: { "node/123": ["0221"], "way/456": ["0219011","0219022"] }.
// Only TERYT identifiers from the imported units are accepted by the client model.
$overridePath=$dir.'/office-jurisdictions.json';
if(is_readable($overridePath)){
 $overrides=json_decode(file_get_contents($overridePath),true);
 if(is_array($overrides))$data['overrides']=$overrides;
 else $data['metadata']['overrideError']='Nieprawidłowy JSON obszarów obsługi';
}
echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
