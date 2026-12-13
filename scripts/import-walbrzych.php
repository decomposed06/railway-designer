<?php
declare(strict_types=1);
// CLI only. Requires PHP cURL. Output is an atomic local snapshot.
if (PHP_SAPI !== 'cli') { exit(1); }
$dir = dirname(__DIR__).'/data/walbrzych';
if (!is_dir($dir) && !mkdir($dir, 0775, true)) { throw new RuntimeException('Cannot create data directory'); }
$query = <<<'OVERPASS'
[out:json][timeout:180];
area["boundary"="administrative"]["admin_level"="6"]["name"="Wałbrzych"]["teryt:terc"="0265011"]->.city;
(
  nwr["building"](area.city);
  way["highway"](area.city);
  nwr["amenity"~"^(school|kindergarten|hospital|clinic|doctors|university|college)$"](area.city);
  nwr["shop"](area.city);
  nwr["office"](area.city);
  nwr["industrial"](area.city);
  nwr["landuse"~"^(industrial|commercial|retail|residential)$"](area.city);
  nwr["public_transport"](area.city);
  nwr["highway"="bus_stop"](area.city);
);
out geom;
OVERPASS;
// Use the official TERYT identifier of the city; fail rather than silently accepting empty results.
$endpoint = getenv('OVERPASS_URL') ?: 'https://overpass-api.de/api/interpreter';
$ch = curl_init($endpoint);
curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query(['data'=>$query]),CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>20,CURLOPT_TIMEOUT=>240,CURLOPT_USERAGENT=>'Phototrans Designer/1.0 (designer.phototrans.eu)']);
$raw = curl_exec($ch);
$status = curl_getinfo($ch,CURLINFO_HTTP_CODE);
$error = curl_error($ch);
curl_close($ch);
if ($raw === false || $status !== 200) { throw new RuntimeException("Overpass HTTP $status: $error"); }
$data = json_decode($raw,true,512,JSON_THROW_ON_ERROR);
if (!empty($data['remark']) || empty($data['elements'])) { throw new RuntimeException('Incomplete or empty Overpass response: '.($data['remark'] ?? 'check administrative boundary tags')); }
$features=[];$counts=[];
foreach ($data['elements'] as $e) {
    $t=$e['tags']??[];$categories=[];
    if(isset($t['building'])) $categories[]='building';
    if($e['type']==='way' && isset($t['highway'])) $categories[]='road';
    $amenity=$t['amenity']??'';
    $map=['school'=>'school','kindergarten'=>'kindergarten','hospital'=>'hospital','clinic'=>'clinic','doctors'=>'clinic','university'=>'education','college'=>'education'];
    if(isset($map[$amenity])) $categories[]=$map[$amenity];
    if(isset($t['shop'])) $categories[]='shop';
    if(isset($t['office'])||isset($t['industrial'])||in_array($t['landuse']??'',['industrial','commercial','retail'],true)) $categories[]='workplace';
    if(isset($t['public_transport'])||($t['highway']??'')==='bus_stop') $categories[]='transit';
    if(!$categories) continue;
    $geometry=null;
    if($e['type']==='node' && isset($e['lon'],$e['lat'])) $geometry=['type'=>'Point','coordinates'=>[$e['lon'],$e['lat']]];
    elseif($e['type']==='way' && !empty($e['geometry'])) {
        $coords=array_map(fn($p)=>[$p['lon'],$p['lat']],$e['geometry']);
        if(count($coords)<2) continue;
        $polygon=count($coords)>=4 && $coords[0]===$coords[count($coords)-1] && !in_array('road',$categories,true);
        $geometry=['type'=>$polygon?'Polygon':'LineString','coordinates'=>$polygon?[$coords]:$coords];
    } elseif($e['type']==='relation') {
        // Preserve relation identity and an approximate representative point; not a reconstructed multipolygon.
        $points=[];foreach($e['members']??[] as $m) {foreach($m['geometry']??[] as $p) if(isset($p['lon'],$p['lat'])) $points[]=$p; if(isset($m['lon'],$m['lat'])) $points[]=$m;}
        if($points) $geometry=['type'=>'Point','coordinates'=>[array_sum(array_column($points,'lon'))/count($points),array_sum(array_column($points,'lat'))/count($points)]];
    }
    if(!$geometry) continue;
    foreach($categories as $cat) $counts[$cat]=($counts[$cat]??0)+1;
    $features[]=['type'=>'Feature','id'=>$e['type'].'/'.$e['id'],'geometry'=>$geometry,'properties'=>['categories'=>$categories,'tags'=>$t,'approximate'=>$e['type']==='relation']];
}
if(!$features || empty($counts['building']) || empty($counts['road'])) throw new RuntimeException('Missing essential city data');
$snapshot=['type'=>'FeatureCollection','metadata'=>['city'=>'Wałbrzych','source'=>'OpenStreetMap contributors','importedAt'=>gmdate('c'),'counts'=>$counts],'features'=>$features];
$tmp=tempnam($dir,'osm-');if($tmp===false) throw new RuntimeException('Cannot create temporary file');
try { if(file_put_contents($tmp,json_encode($snapshot,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR))===false || !chmod($tmp,0644) || !rename($tmp,$dir.'/osm.geojson')) throw new RuntimeException('Cannot save snapshot'); } finally { if(is_file($tmp)) unlink($tmp); }
echo json_encode($counts,JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE).PHP_EOL;
