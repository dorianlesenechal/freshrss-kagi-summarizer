<?php
$kagi_strings = [
  'loading_summary' => _t('ext.kagiSummarizer.ui.loading_summary'),
  'error' => _t('ext.kagiSummarizer.ui.error'),
];
?>
var kagi_strings = <?= json_encode($kagi_strings, JSON_HEX_TAG | JSON_HEX_AMP | JSON_THROW_ON_ERROR) ?>;
