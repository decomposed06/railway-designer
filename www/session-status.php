<?php
require __DIR__.'/auth-session.php';
header('Content-Type: application/json');
$uid=designer_uid();
echo json_encode(['logged_in'=>$uid>0,'csrf'=>$uid?($_SESSION['csrf']??=bin2hex(random_bytes(32))):null]);
