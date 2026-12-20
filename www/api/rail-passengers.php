<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$path=dirname(__DIR__,2).'/data/walbrzych/rail-passengers.json';
if (!file_exists($path)) { echo json_encode(['available'=>false,'stations'=>[]]); exit; }
if (!is_readable($path)) { http_response_code(500); echo json_encode(['error'=>'Nie można odczytać danych UTK']); exit; }
readfile($path);
