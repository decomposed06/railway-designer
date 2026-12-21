<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$school=($_GET['kind']??'')==='school';
$path=dirname(__DIR__,2).'/data/walbrzych/'.($school?'gus-school.json':'gus-commuting.json');
if(!is_readable($path)){echo '{"available":false}';exit;}
$data=json_decode(file_get_contents($path),true);
if(!is_array($data)||($data['version']??null)!==1||($school?(!is_string($data['schoolYear']??null)||!is_array($data['flows']['primary']??null)||!is_array($data['flows']['secondary']??null)):(!is_array($data['units']??null)||!is_array($data['flows']??null)))){http_response_code(503);echo '{"error":"Nieprawidłowy import GUS"}';exit;}
echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
