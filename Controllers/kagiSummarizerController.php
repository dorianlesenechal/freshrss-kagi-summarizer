<?php

declare(strict_types=1);

class FreshExtension_kagiSummarizer_Controller extends Minz_ActionController {
  private const TYPES = ['summary', 'takeaway'];

  public function kagiStringsAction(): void {
    // null = no layout
    $this->view->_layout(null);
    $this->view->_path('kagiSummarizer/strings.js');
    header('Content-Type: application/javascript; charset=UTF-8');
  }

  public function summarizeAction(): void {
    // The JSON is echoed below. The empty view stops Minz from rendering a layout or a missing file.
    $this->view->_layout(null);
    $this->view->_path('kagiSummarizer/empty.phtml');
    header('Content-Type: application/json; charset=UTF-8');

    $conf = FreshRSS_Context::userConf();
    $kagi_token = $conf->hasParam('kagi_token') ? trim((string)$conf->kagi_token) : '';
    $kagi_language = $conf->hasParam('kagi_language') ? (string)$conf->kagi_language : '';

    if ($kagi_token === '') {
      echo json_encode([
        'response' => [
          'output_text' => _t('ext.kagiSummarizer.ui.no_token_configured'),
          'error' => 'configuration',
        ],
        'status' => 200,
      ], JSON_THROW_ON_ERROR);
      return;
    }

    $type = Minz_Request::paramString('type');
    if (!in_array($type, self::TYPES, true)) {
      echo json_encode(['status' => 400], JSON_THROW_ON_ERROR);
      return;
    }

    $entry = FreshRSS_Factory::createEntryDao()->searchById(Minz_Request::paramString('id'));
    if ($entry === null) {
      echo json_encode(['status' => 404], JSON_THROW_ON_ERROR);
      return;
    }

    // link() returns an HTML-encoded value (see its docblock), so decode it before sending it to Kagi.
    // Without true, link() falls back to the GUID when the link is empty.
    $link = html_entity_decode($entry->link(), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    if ($link === '') {
      echo json_encode(['status' => 400], JSON_THROW_ON_ERROR);
      return;
    }

    $url = 'https://kagi.com/mother/summary_labs'
      . '?summary_type=' . urlencode($type)
      . '&target_language=' . urlencode($kagi_language)
      . '&url=' . urlencode($link);

    $curl = curl_init($url);
    curl_setopt_array($curl, [
      CURLOPT_HTTPHEADER => [
        'Content-Type: application/json; charset=UTF-8',
        'Authorization: ' . $kagi_token,
      ],
      CURLOPT_RETURNTRANSFER => true,
    ]);
    $response = curl_exec($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);

    if ($response === false) {
      echo json_encode(['status' => 502], JSON_THROW_ON_ERROR);
      return;
    }

    echo json_encode([
      'response' => json_decode($response),
      'status' => $status,
    ], JSON_THROW_ON_ERROR);
  }
}
