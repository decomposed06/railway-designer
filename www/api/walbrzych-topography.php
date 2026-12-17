<?php
declare(strict_types=1);
// Optional OSM background, independent of simulation demand data.
header('Content-Type: application/json; charset=utf-8');
$path=dirname(__DIR__,2).'/data/walbrzych/topography.geojson';
if(!is_readable($path)){
    http_response_code(404);
    echo json_encode(['error'=>'Brak dodatkowego podkładu topograficznego. Uruchom scripts/import-walbrzych-topography.py.'],JSON_UNESCAPED_UNICODE);
    exit;
}
header('Cache-Control: public, max-age=300');
readfile($path);
