<?php
header('Content-Type: application/json; charset=utf-8');
$p=dirname(__DIR__,2).'/data/walbrzych/population.geojson';
if(!is_readable($p)){http_response_code(404);echo json_encode(['error'=>'Uruchom importer populacji']);exit;}
readfile($p);
