<?php
header('Content-Type: application/json; charset=utf-8');
$p=dirname(__DIR__,2).'/data/walbrzych/gus-grid.geojson';
if(!is_readable($p)){http_response_code(404);echo json_encode(['error'=>'Uruchom scripts/export-gus-grid.py']);exit;}
header('Cache-Control: public, max-age=3600');
readfile($p);
