<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
$path=dirname(__DIR__,2).'/data/walbrzych/walking-elevation.json';
header('Cache-Control: no-cache');
if(!is_readable($path)){http_response_code(404);echo '{"error":"Brak lokalnego NMT dla sieci pieszej"}';exit;}
readfile($path);
