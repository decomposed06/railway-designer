<?php
declare(strict_types=1);
header('Content-Type: application/json');
function fail($code,$message){http_response_code($code);echo json_encode(['error'=>$message]);exit;}
$x=filter_input(INPUT_GET,'x',FILTER_VALIDATE_INT);
$y=filter_input(INPUT_GET,'y',FILTER_VALIDATE_INT);
if($x===false||$x===null||$y===false||$y===null||$x<0||$x>65535||$y<0||$y>65535)fail(400,'Invalid tile');
$key="railway:nmt:v1:16:$x:$y";
$m=new Memcached();$m->addServer('127.0.0.1',11211);
$hit=$m->get($key);if(is_string($hit)){header('Cache-Control: public, max-age=604800');header('X-NMT-Cache: memory');echo $hit;exit;}
$dir=dirname(__DIR__,2).'/cache/nmt';
if(!is_writable($dir))fail(503,'Cache directory unavailable');
$file="$dir/16-$x-$y.tif";
if(isset($_GET['cached'])&&!is_file($file)){http_response_code(404);header('Cache-Control: no-store');echo '{"error":"Cache miss"}';exit;}
$lock=fopen($file.'.lock','c');if(!$lock||!flock($lock,LOCK_EX))fail(503,'Cache lock unavailable');
$size=40075016.68557849/65536;$half=20037508.342789244;
$left=$x*$size-$half;$top=$half-$y*$size;
$right=$left+$size;$bottom=$top-$size;
if(!is_file($file)){
// WCS endpoint and coverage can be overridden in local configuration.
$configFile=dirname(__DIR__,2).'/config/terrain.local.php';
$config=is_file($configFile)?require $configFile:[];
$url=$config['wcs']??'https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF';
$coverage=$config['coverage']??'DTM_PL-KRON86-NH_TIFF';
$source='WCS:'.$url.(str_contains($url,'?')?'&':'?').'VERSION=1.0.0&COVERAGE='.rawurlencode($coverage);
$tmp=$file.'.tmp.tif';
$args=['gdalwarp','--config','GDAL_HTTP_TIMEOUT','60','--config','GDAL_HTTP_CONNECTTIMEOUT','10','-oo','CACHE='.$dir,'-overwrite','-t_srs','EPSG:3857','-te',(string)$left,(string)$bottom,(string)$right,(string)$top,'-ts','256','256','-ot','Float32','-dstnodata','-9999','-r','bilinear',$source,$tmp];
exec('timeout 75s '.implode(' ',array_map('escapeshellarg',$args)).' 2>&1',$out,$rc);
if($rc!==0||!is_file($tmp)){@unlink($tmp);error_log('Railway NMT: '.implode(' ',$out));fail(502,'GUGiK WCS download failed');}
rename($tmp,$file);
}
$raw=$file.'.bin';
exec('timeout 15s gdal_translate -q -of ENVI -ot Float32 '.escapeshellarg($file).' '.escapeshellarg($raw).' 2>&1',$out,$rc);
if($rc!==0||!is_file($raw))fail(502,'GDAL conversion failed');
$data=file_get_contents($raw);@unlink($raw);@unlink(preg_replace('/\\.bin$/','.hdr',$raw));@unlink($raw.'.aux.xml');
if(strlen($data)!==262144)fail(502,'Invalid tile size');
$json=json_encode(['x'=>$x,'y'=>$y,'zoom'=>16,'size'=>256,'encoding'=>'float32-le-base64','nodata'=>-9999,'data'=>base64_encode($data)]);
header('Cache-Control: public, max-age=604800');$m->set($key,$json,604800);flock($lock,LOCK_UN);fclose($lock);echo $json;
