<?php

class KagiSummarizerExtension extends Minz_Extension {
  public function init() {
    parent::init();
    $this->registerTranslates();
    $this->registerViews();
    $this->registerController('kagiSummarizer');
    $this->registerHook(Minz_HookType::EntryBeforeDisplay, [$this, 'addSummarizeButton']);
    Minz_View::appendStyle($this->getFileUrl('style.css'));
    Minz_View::appendScript($this->getFileUrl('script.js'), defer: false, async: false);
    Minz_View::appendScript(Minz_Url::display(['c' => 'kagiSummarizer', 'a' => 'kagiStrings']), defer: true, async: false);
  }

  public function handleConfigureAction() {
    parent::handleConfigureAction();
    if (!Minz_Request::isPost()) {
      return;
    }

    $kagi_token = Minz_Request::paramString('kagi_token', plaintext: true);
    $prefix = 'https://kagi.com/search?token=';
    if (str_starts_with($kagi_token, $prefix)) {
      $kagi_token = substr($kagi_token, strlen($prefix));
    }

    $conf = FreshRSS_Context::userConf();
    $conf->kagi_token = $kagi_token;
    $conf->kagi_language = Minz_Request::paramString('kagi_language');
    $conf->save();
  }

  public function addSummarizeButton(FreshRSS_Entry $entry): FreshRSS_Entry {
    $url_summary = Minz_Url::display([
      'c' => 'kagiSummarizer',
      'a' => 'summarize',
      'params' => [
        'id' => $entry->id(),
        'type' => 'summary',
      ],
    ]);
    $url_key_moments = Minz_Url::display([
      'c' => 'kagiSummarizer',
      'a' => 'summarize',
      'params' => [
        'id' => $entry->id(),
        'type' => 'takeaway',
      ],
    ]);
    $entry->_content(
      '<div class="kagi-summary">'
      . '<div class="kagi-actions">'
      . '<a class="btn" href="' . $url_summary . '">' . _t('ext.kagiSummarizer.ui.summarize_button') . '</a>'
      . '<a class="btn" href="' . $url_key_moments . '">' . _t('ext.kagiSummarizer.ui.key_moments_button') . '</a>'
      . '</div>'
      . '<p class="kagi-status hidden alert" role="status"></p>'
      . '<div class="kagi-content hidden"></div>'
      . '</div>'
      . $entry->content()
    );
    return $entry;
  }
}
