<?php
declare(strict_types=1);
// CLI only. Requires PHP cURL. Output is an atomic local snapshot.
if (PHP_SAPI !== 'cli') { exit(1); }
$dir = dirname(__DIR__).'/data/walbrzych';
if (!is_dir($dir) && !mkdir($dir, 0775, true)) { throw new RuntimeException('Cannot create data directory'); }
$area='area["boundary"="administrative"]["name"="Wałbrzych"]["teryt:terc"="0265011"]->.city;';
$parts=[
 'buildings'=>'nwr["building"](area.city);',
 'roads'=>'way["highway"](area.city);',
 'education-health'=>'nwr["amenity"~"^(school|kindergarten|hospital|clinic|doctors|university|college)$"](area.city);nwr["building"="school"](area.city);nwr["name"~"(Zespół Szkół|Zespół Szkolno-Przedszkolny|Liceum|Technikum|Szkoła Branżowa|Szkoła Podstawowa|Gimnazjum)",i](area.city);',
 'shops'=>'nwr["shop"](area.city);',
 'workplaces'=>'nwr["office"](area.city);nwr["industrial"](area.city);nwr["landuse"~"^(industrial|commercial|retail|residential)$"](area.city);',
 'transit'=>'nwr["public_transport"](area.city);nwr["highway"="bus_stop"](area.city);nwr["highway"~"^(turning_circle|turning_loop)$"](area.city);nwr["amenity"="bus_station"](area.city);nwr["railway"~"^(station|halt)$"](area.city);'
];
$endpoints=getenv('OVERPASS_URL')?[getenv('OVERPASS_URL')]:['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
$refresh=in_array('--refresh',$argv,true);
$only=null;foreach($argv as $arg)if(str_starts_with($arg,'--refresh-part='))$only=substr($arg,15);
if($only!==null&&!isset($parts[$only]))throw new RuntimeException('Unknown import part: '.$only);
$cache=$dir.'/overpass';
if(!is_dir($cache)&&!mkdir($cache,0775,true)) throw new RuntimeException('Cannot create cache');
function requestOverpass(string $query,array $endpoints): array {
    $last='';
    for($round=0;$round<2;$round++){
        foreach($endpoints as $endpoint){
            fwrite(STDERR,"  $endpoint (attempt ".($round+1).")\n");
            $ch=curl_init($endpoint.'?'.http_build_query(['data'=>$query], '', '&', PHP_QUERY_RFC3986));
            curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>20,CURLOPT_TIMEOUT=>240,CURLOPT_USERAGENT=>'Phototrans Designer/1.0 (designer.phototrans.eu)',CURLOPT_ENCODING=>'']);
            $raw=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);$error=curl_error($ch);curl_close($ch);
            if($raw!==false && $status===200){
                try{$d=json_decode($raw,true,512,JSON_THROW_ON_ERROR);if(isset($d['elements'])&&is_array($d['elements'])&&empty($d['remark']))return $d;$last=$d['remark']??'Invalid response';}catch(JsonException $e){$last=$e->getMessage();}
            }else{$last="HTTP $status $error ".substr(strip_tags((string)$raw),0,500);}
            fwrite(STDERR,"  Failed: $last\n");sleep(min(120,10*(2**$round)));
        }
        if($round===0)sleep(20);
    }
    throw new RuntimeException("Overpass failed: $last");
}
$elements=[];
foreach($parts as $name=>$body){
    $query='[out:json][timeout:180];'.$area.'('.$body.');out geom;';
    $path=$cache.'/'.$name.'-'.substr(hash('sha256',$query),0,12).'.json';
    fwrite(STDERR,"Import: $name\n");
    $d=null;
    if(!$refresh && $only!==$name && is_readable($path)){
        $candidate=json_decode(file_get_contents($path),true);
        if(isset($candidate['elements'])&&is_array($candidate['elements'])&&empty($candidate['remark'])){$d=$candidate;fwrite(STDERR,"  cache hit\n");}
    }
    if($d===null){
        try {
            $d=requestOverpass($query,$endpoints);
        } catch(RuntimeException $e) {
            if(in_array($name,['buildings','roads'],true)) throw $e;
            // Smaller type-specific requests, with independent resumable cache.
            $d=['elements'=>[]];
            foreach(['node','way','relation'] as $type){
                $sub=str_replace('nwr[',$type.'[',$body);
                if($type!=='node') $sub=str_replace('nwr[',$type.'[',$sub);
                $q='[out:json][timeout:60];'.$area.'('.$sub.');out geom;';
                $p=$cache.'/'.$name.'-'.$type.'-'.substr(hash('sha256',$q),0,12).'.json';
                $part=(!$refresh&&is_readable($p))?json_decode(file_get_contents($p),true):null;
                if(!isset($part['elements'])||!empty($part['remark'])){
                    $part=requestOverpass($q,$endpoints);
                    $tmp=tempnam($cache,'part-');
                    if($tmp===false)throw new RuntimeException('Cannot create cache file');
                    try{if(file_put_contents($tmp,json_encode($part,JSON_THROW_ON_ERROR))===false||!rename($tmp,$p))throw new RuntimeException('Cannot save cache');}finally{if(is_file($tmp))unlink($tmp);}
                    sleep(3);
                }
                foreach($part['elements'] as $el)$d['elements'][$el['type'].'/'.$el['id']]=$el;
            }
            $d['elements']=array_values($d['elements']);
        }
        if(in_array($name,['buildings','roads'],true)&&empty($d['elements']))throw new RuntimeException("Empty $name: verify OSM boundary tags");
        $tmp=tempnam($cache,'part-');
        if($tmp===false)throw new RuntimeException('Cannot create cache file');
        try{if(file_put_contents($tmp,json_encode($d,JSON_THROW_ON_ERROR))===false||!rename($tmp,$path))throw new RuntimeException('Cannot save cache');}finally{if(is_file($tmp))unlink($tmp);}
        sleep(3);
    }
    fwrite(STDERR,"  ".count($d['elements'])." elements\n");
    foreach($d['elements'] as $e)$elements[$e['type'].'/'.$e['id']]=$e;
}
$data=['elements'=>$elements];
$features=[];$counts=[];
foreach ($data['elements'] as $e) {
    $t=$e['tags']??[];$categories=[];
    if(isset($t['building'])) $categories[]='building';
    if($e['type']==='way' && isset($t['highway'])) $categories[]='road';
    $amenity=$t['amenity']??'';
    $map=['school'=>'school','kindergarten'=>'kindergarten','hospital'=>'hospital','clinic'=>'clinic','doctors'=>'clinic','university'=>'education','college'=>'education'];
    if(isset($map[$amenity])) $categories[]=$map[$amenity];
    if(!in_array('school',$categories,true)&&!in_array($amenity,['kindergarten','university','college'],true)&&(($t['building']??'')==='school'||preg_match('/\b(?:Zespół\s+Szkół|Zespół\s+Szkolno[-– ]Przedszkolny|Liceum|Technikum|Szkoła\s+Branżowa|Szkoła\s+Podstawowa|Gimnazjum)\b/iu',$t['name']??''))) $categories[]='school';
    if(isset($t['shop'])) $categories[]='shop';
    if(isset($t['office'])||isset($t['industrial'])||in_array($t['landuse']??'',['industrial','commercial','retail'],true)) $categories[]='workplace';
    if(isset($t['public_transport'])||($t['highway']??'')==='bus_stop') $categories[]='transit';
    if(in_array($t['highway']??'',['turning_circle','turning_loop'],true)||$amenity==='bus_station') $categories[]='turnback';
    if(in_array($t['railway']??'',['station','halt'],true)) $categories[]='rail';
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
