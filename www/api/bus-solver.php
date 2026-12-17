<?php
// The solver accepts only model data, never a command or path from a client.
require dirname(__DIR__).'/auth-session.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function solverFail($code,$msg){http_response_code($code);echo json_encode(['ok'=>false,'error'=>$msg]);exit;}
if($_SERVER['REQUEST_METHOD']!=='POST')solverFail(405,'Method not allowed');
if(!designer_uid())solverFail(401,'Brak aktywnej sesji');
if(empty($_SESSION['csrf'])||empty($_SERVER['HTTP_X_CSRF_TOKEN'])||!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']))solverFail(403,'Nieprawidłowy token CSRF');
session_write_close();
$raw=file_get_contents('php://input',false,null,0,24000001);
if($raw===false||strlen($raw)>24000000)solverFail(413,'Model solvera przekracza 24 MB');
if(!is_executable('/usr/bin/python3'))solverFail(503,'Brak /usr/bin/python3 na serwerze');
if(!function_exists('proc_open'))solverFail(503,'PHP nie udostępnia proc_open');
$script=dirname(__DIR__,2).'/scripts/solve-bus-corridors.py';
if(!is_readable($script))solverFail(503,'Brak skryptu solvera na serwerze');
// One server-side solve at a time; don't tie up concurrent PHP workers.
$lock=fopen(sys_get_temp_dir().'/designer-bus-corridor-solver.lock','c');
if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))solverFail(429,'Solver jest zajęty. Spróbuj ponownie później.');
$in=tmpfile();$out=tmpfile();$err=tmpfile();
if(!$in||!$out||!$err)solverFail(503,'Nie można utworzyć pliku tymczasowego solvera');
if(fwrite($in,$raw)!==strlen($raw))solverFail(503,'Nie udało się przekazać danych solverowi');
unset($raw);rewind($in);
@set_time_limit(75);
$process=proc_open(['/usr/bin/python3',$script],[$in,$out,$err],$pipes,null,['PATH'=>'/usr/bin:/bin','OPENBLAS_NUM_THREADS'=>'1','OMP_NUM_THREADS'=>'1']);
if(!is_resource($process))solverFail(503,'Nie udało się uruchomić solvera');
$deadline=microtime(true)+65;
do{
 $state=proc_get_status($process);
 if(!$state['running'])break;
 if(microtime(true)>$deadline||connection_aborted()){proc_terminate($process,9);proc_close($process);solverFail(504,'Solver przekroczył limit czasu serwera');}
 usleep(100000);
}while(true);
proc_close($process);
rewind($out);$result=stream_get_contents($out,24000001);if(strlen($result)>24000000)solverFail(503,'Odpowiedź solvera przekracza 24 MB');$decoded=json_decode($result,true);
if(!is_array($decoded)||!array_key_exists('ok',$decoded)){rewind($err);error_log('Bus corridor solver: '.stream_get_contents($err,2000));solverFail(503,'Solver zakończył się błędem. Sprawdź log PHP i SciPy.');}
if(!$decoded['ok'])http_response_code(422);
echo $result;
