<?php
// Приём заявок с сайта. Письмо уходит на адрес ниже.
// Если хостинг блокирует mail() — подключите SMTP (например, PHPMailer) или смените адрес отправителя.
$TO   = 'hoof.business@mail.ru';
$host = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
$FROM = 'no-reply@' . preg_replace('/^www\./', '', $host);

header('Content-Type: application/json; charset=utf-8');
function out($ok, $err = null) { echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'error' => $err], JSON_UNESCAPED_UNICODE); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); out(false, 'Метод не поддерживается.'); }
if (!empty($_POST['website'])) out(true); // ловушка для ботов

function clean($v) { return trim(preg_replace('/[\r\n]+/', ' ', strip_tags((string)$v))); }
$name  = clean($_POST['name'] ?? '');
$phone = clean($_POST['phone'] ?? '');
if ($name === '' || $phone === '') { http_response_code(422); out(false, 'Укажите имя и телефон.'); }
if (empty($_POST['agree1']) || empty($_POST['agree2'])) { http_response_code(422); out(false, 'Нужно подтвердить согласия.'); }

$labels = [
  'source' => 'Откуда', 'topic' => 'Тема', 'name' => 'Имя', 'phone' => 'Телефон',
  'org' => 'Организация', 'place' => 'Где находится хозяйство', 'heads' => 'Поголовье',
  'role' => 'Должность', 'company' => 'Компания', 'region' => 'Регион', 'torg' => 'Хозяйство', 'tregion' => 'Регион', 'tcount' => 'Сколько человек обучать', 'comment' => 'Комментарий',
];
$lines = [];
foreach ($labels as $k => $label) {
  if (!isset($_POST[$k])) continue;
  $v = $k === 'comment' ? trim(strip_tags((string)$_POST[$k])) : clean($_POST[$k]);
  if ($v !== '') $lines[] = $label . ': ' . $v;
}
$lines[] = 'Согласие на обработку данных и политику: да';
$lines[] = 'Дата: ' . date('d.m.Y H:i');

$subjText = 'Заявка с сайта «Копытное дело»';
if (($_POST['topic'] ?? '') === 'Обучение') $subjText .= ' — Обучение';
$subject = '=?UTF-8?B?' . base64_encode($subjText) . '?=';
$headers = "From: $FROM\r\nReply-To: $FROM\r\nContent-Type: text/plain; charset=UTF-8\r\nMIME-Version: 1.0";
$sent = @mail($TO, $subject, implode("\n", $lines), $headers);
if (!$sent) { http_response_code(500); out(false, 'Не удалось отправить заявку. Позвоните: +7 912 455-59-64.'); }
out(true);
