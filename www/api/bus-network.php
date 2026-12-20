<?php
require dirname(__DIR__).'/auth-session.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function failnet($code,$msg){http_response_code($code);echo json_encode(['error'=>$msg]);exit;}
$uid=designer_uid();$method=$_SERVER['REQUEST_METHOD'];
if($method==='POST'){
 if(!$uid)failnet(401,'Brak aktywnej sesji użytkownika');
 if(empty($_SESSION['csrf']))failnet(403,'Brak tokenu CSRF w sesji');
 if(empty($_SERVER['HTTP_X_CSRF_TOKEN']))failnet(403,'Brak nagłówka X-CSRF-Token');
 if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']))failnet(403,'Niezgodny token CSRF');
}
session_write_close();
$db=designer_auth_db();if(!$db)failnet(503,'Brak bazy danych');
function nq($sql,$args=[]){global $db;$r=@pg_query_params($db,$sql,$args);if(!$r)failnet(503,'Błąd bazy sieci');return $r;}

// A network contains many numeric load arrays. Decoding the complete JSON
// into PHP arrays consumes several times the size of the actual request.
// Keep the request as text and let PostgreSQL validate/compose the JSONB.
const NET_JSON_LIMIT=134217728; // 128 MiB of uncompressed JSON
const NET_GZIP_LIMIT=100663296; // 96 MiB of compressed wire data
// Allow room for the bounded JSON string, compressed input and DB parameter.
// Never lower a higher (or unlimited) configured PHP limit.
$mem=trim((string)ini_get('memory_limit'));
if(preg_match('/^(\d+)\s*([KMG]?)$/i',$mem,$m)){
 $bytes=(float)$m[1]*([''=>1,'K'=>1024,'M'=>1048576,'G'=>1073741824][strtoupper($m[2])]);
 if($bytes>0&&$bytes<384*1048576)@ini_set('memory_limit','384M');
}
if($method==='GET'){
 $r=$uid?nq('SELECT revision,lines::text AS lines FROM designer.bus_network_versions WHERE user_id=$1 ORDER BY revision DESC LIMIT 1',[$uid]):nq('SELECT revision,lines::text AS lines FROM designer.bus_network_versions WHERE published ORDER BY created_at DESC LIMIT 1');
 $row=pg_fetch_assoc($r);
 // The JSONB is already valid JSON. Do not materialize it as PHP objects.
 if($row)echo '{"revision":',(int)$row['revision'],',"lines":',$row['lines'],'}';
 else echo '{"revision":0,"lines":null}';
 exit;
}
if($method!=='POST')failnet(405,'Method not allowed');
$gzip=strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))==='application/gzip';
$wireLimit=$gzip?NET_GZIP_LIMIT:NET_JSON_LIMIT;
if(isset($_SERVER['CONTENT_LENGTH'])&&(float)$_SERVER['CONTENT_LENGTH']>$wireLimit)failnet(413,'Sieć za duża (limit '.($gzip?'96 MiB gzip':'128 MiB JSON').')');
$raw=file_get_contents('php://input',false,null,0,$wireLimit+1);
if($raw===false)failnet(400,'Nie można odczytać sieci');
if(strlen($raw)>$wireLimit)failnet(413,'Sieć za duża (limit '.($gzip?'96 MiB gzip':'128 MiB JSON').')');
if($gzip){
 if(!function_exists('gzdecode'))failnet(415,'Serwer nie obsługuje gzip; prześlij JSON');
 $decoded=@gzdecode($raw,NET_JSON_LIMIT+1);
 unset($raw);
 if($decoded===false)failnet(413,'Nieprawidłowy gzip lub sieć przekracza 128 MiB po dekompresji');
 $raw=$decoded;unset($decoded);
 if(strlen($raw)>NET_JSON_LIMIT)failnet(413,'Sieć przekracza 128 MiB po dekompresji');
}

// The staging table exists only in this transaction/session. No published or
// draft revision is written until the entire request is parsed and validated.
nq('BEGIN');
if(!@pg_query($db,'CREATE TEMP TABLE bus_network_input (doc jsonb NOT NULL) ON COMMIT DROP')){
 nq('ROLLBACK');failnet(503,'Nie można utworzyć tabeli tymczasowej zapisu sieci (sprawdź uprawnienie TEMP w bazie)');
}
$insert=@pg_query_params($db,'INSERT INTO pg_temp.bus_network_input(doc) VALUES ($1::jsonb)',[$raw]);
unset($raw);
if(!$insert){nq('ROLLBACK');failnet(400,'Nie można przetworzyć JSON sieci');}
$meta=pg_fetch_assoc(nq("SELECT jsonb_typeof(doc) AS doc_type,
 jsonb_typeof(doc->'revision') AS revision_type,doc->>'revision' AS revision,
 jsonb_typeof(doc->'lines') AS lines_type,jsonb_typeof(doc->'append') AS append_type,
 jsonb_typeof(doc->'patch') AS patch_type,jsonb_typeof(doc->'published') AS published_type,
 doc->>'published' AS published FROM pg_temp.bus_network_input"));
function invalidnet($message){nq('ROLLBACK');failnet(400,$message);}
if($meta['doc_type']!=='object'||$meta['revision_type']!=='number'||!preg_match('/^(0|[1-9][0-9]{0,9})$/D',$meta['revision']??'')||(float)$meta['revision']>2147483646)invalidnet('Nieprawidłowa sieć');
$requested=(int)$meta['revision'];
$append=!in_array($meta['append_type'],[null,'null'],true);
$patch=!in_array($meta['patch_type'],[null,'null'],true);
if(!in_array($meta['published_type'],[null,'null','boolean'],true))invalidnet('Nieprawidłowa publikacja');
$published=$meta['published']==='true';
if($append&&($meta['append_type']!=='array'||$patch||$published))invalidnet('Nieprawidłowe dodawanie linii');
if($patch&&(!in_array($meta['patch_type'],['object','array'],true)||$published))invalidnet('Nieprawidłowa aktualizacja');
if(!$append&&!$patch&&$meta['lines_type']!=='array')invalidnet('Nieprawidłowa sieć');
// The old endpoint also accepted a JSON list of sequential patch indices.
if($patch&&$meta['patch_type']==='array'){
 nq("UPDATE pg_temp.bus_network_input SET doc=jsonb_set(doc,'{patch}',(SELECT COALESCE(jsonb_object_agg((ord-1)::text,v),'{}'::jsonb) FROM jsonb_array_elements(doc->'patch') WITH ORDINALITY p(v,ord)))");
}
$source=$patch?"jsonb_each(doc->'patch') AS a(i,line)":($append?"jsonb_array_elements(doc->'append') AS a(line)":"jsonb_array_elements(doc->'lines') AS a(line)");
$validation=pg_fetch_assoc(nq("SELECT count(*) AS n,count(*) FILTER (WHERE NOT (CASE
 WHEN jsonb_typeof(a.line)='object' AND a.line->'name' IS NOT NULL AND a.line->'name'<>'null'::jsonb AND jsonb_typeof(a.line->'path')='array'
 THEN jsonb_array_length(a.line->'path')>=2 ELSE false END)) AS invalid
 FROM pg_temp.bus_network_input CROSS JOIN LATERAL ".$source));
if((int)$validation['invalid'])invalidnet('Nieprawidłowa linia');
if(($append||$patch)&&!(int)$validation['n'])invalidnet($append?'Nieprawidłowe dodawanie linii':'Nieprawidłowa aktualizacja');

nq('SELECT pg_advisory_xact_lock(83421,$1)',[$uid]);
$row=pg_fetch_assoc(nq('SELECT COALESCE(max(revision),0) AS rev FROM designer.bus_network_versions WHERE user_id=$1',[$uid]));
$rev=(int)$row['rev'];
if($rev!==$requested){nq('ROLLBACK');failnet(409,'Sieć zmieniona na innym komputerze. Zachowaj lokalną kopię i odśwież stronę.');}
if($append||$patch){
 if(!$rev){nq('ROLLBACK');failnet(409,'Brak zapisanej sieci');}
}
if($append){
 nq("INSERT INTO designer.bus_network_versions(user_id,revision,lines,published)
 SELECT $1,$2,v.lines || (i.doc->'append'),false FROM designer.bus_network_versions v CROSS JOIN pg_temp.bus_network_input i WHERE v.user_id=$1 AND v.revision=$3",[$uid,$rev+1,$rev]);
}elseif($patch){
 $row=pg_fetch_assoc(nq('SELECT jsonb_array_length(lines) AS n FROM designer.bus_network_versions WHERE user_id=$1 AND revision=$2',[$uid,$rev]));
 $indices=pg_fetch_assoc(nq("SELECT count(*) AS invalid FROM pg_temp.bus_network_input CROSS JOIN LATERAL jsonb_each(doc->'patch') p(i,line)
 WHERE NOT (CASE WHEN i ~ '^(0|[1-9][0-9]{0,9})$' THEN i::bigint < $1::bigint ELSE false END)",[(int)($row['n']??0)]));
 if((int)$indices['invalid'])invalidnet('Nieprawidłowy indeks linii');
 nq("WITH patch AS (SELECT p.i::bigint AS i,p.line FROM pg_temp.bus_network_input CROSS JOIN LATERAL jsonb_each(doc->'patch') p(i,line))
 INSERT INTO designer.bus_network_versions(user_id,revision,lines,published)
 SELECT $1,$2,jsonb_agg(COALESCE(p.line,a.line) ORDER BY a.ord),false FROM designer.bus_network_versions v CROSS JOIN LATERAL jsonb_array_elements(v.lines) WITH ORDINALITY a(line,ord)
 LEFT JOIN patch p ON p.i=a.ord-1 WHERE v.user_id=$1 AND v.revision=$3",[$uid,$rev+1,$rev]);
}else{
 if(!$rev&&!(int)$validation['n']){nq('ROLLBACK');echo json_encode(['revision'=>0]);exit;}
 nq("INSERT INTO designer.bus_network_versions(user_id,revision,lines,published) SELECT $1,$2,doc->'lines',$3 FROM pg_temp.bus_network_input",[$uid,$rev+1,$published?'true':'false']);
}
nq('COMMIT');
echo json_encode(['revision'=>$rev+1]);
