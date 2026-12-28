<?php
// Adds one visit and answers with the total. Only a number is kept, nothing about
// the visitor. The lock makes simultaneous visits wait for each other.
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit;
}

$file = @fopen(__DIR__ . '/views.txt', 'c+');
if (!$file || !flock($file, LOCK_EX)) {
    http_response_code(500);
    exit;
}

$total = (int) stream_get_contents($file) + 1;
rewind($file);
fwrite($file, (string) $total); // never shorter than before: no need to truncate
fclose($file);

echo $total;
