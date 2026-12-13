<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
$path=dirname(__DIR__,2).'/data/walbrzych/osm.geojson';
if(!is_readable($path)){http_response_code(404);echo json_encode(['error'=>'Brak importu. Uruchom php scripts/import-walbrzych.php']);exit;}
header('Cache-Control: public, max-age=300');
readfile($path);
