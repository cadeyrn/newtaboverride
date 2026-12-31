'use strict';

class RecentlyClosed {
  /**
   * Ignore earlier reads if the list changes again before Firefox returns them.
   *
   * @type {number}
   */
  static #revision = 0;

  /**
   * Render the list in the override page so the address bar stays empty.
   *
   * @param {tabs.Tab|null} tab - the new tab
   * @param {string} theme - the user's selected theme
   *
   * @returns {void}
   */
  static init (tab, theme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = browser.i18n.getUILanguage();
    document.title = browser.i18n.getMessage('type_options_recently_closed');
    document.body.replaceChildren(document.getElementById('recently-closed').content);
    document.querySelector('h1 span').textContent = document.title;

    // Never query the regular session from a private window.
    if (!tab || tab.incognito) {
      document.querySelector('[role="status"]').textContent = browser.i18n.getMessage('recently_closed_private');

      return;
    }

    browser.sessions.onChanged.addListener(RecentlyClosed.#refresh);
    void RecentlyClosed.#refresh();
  }

  /**
   * Show individual tabs in Firefox's order, excluding windows and the extension's own pages.
   *
   * @returns {Promise<void>}
   */
  static async #refresh () {
    const revision = ++RecentlyClosed.#revision;
    const $list = document.querySelector('ul');
    const $status = document.querySelector('[role="status"]');

    try {
      const sessions = await browser.sessions.getRecentlyClosed({ maxResults: browser.sessions.MAX_SESSION_RESULTS });

      if (revision !== RecentlyClosed.#revision) {
        return;
      }

      const extensionUrl = browser.runtime.getURL('/');
      const tabs = sessions.filter(({ tab }) => tab?.sessionId && !tab.incognito && tab.url &&
        !tab.url.startsWith(extensionUrl) && !['about:blank', 'about:newtab', 'about:home'].includes(tab.url));
      const formatter = new Intl.DateTimeFormat(browser.i18n.getUILanguage(), { dateStyle: 'short', timeStyle: 'short' });
      const $items = document.createDocumentFragment();
      const focusedId = document.activeElement?.dataset.sessionId;
      let $focusedButton = null;

      for (const { tab, lastModified } of tabs) {
        const $item = document.createElement('li');
        const $button = RecentlyClosed.#createButton(tab, lastModified, formatter);

        if (tab.sessionId === focusedId) {
          $focusedButton = $button;
        }

        $item.appendChild($button);
        $items.appendChild($item);
      }

      $list.replaceChildren($items);
      $status.textContent = $list.childElementCount ? '' : browser.i18n.getMessage('recently_closed_empty');
      $focusedButton?.focus({ preventScroll: true });
    }
    catch {
      if (revision === RecentlyClosed.#revision) {
        $list.replaceChildren();
        $status.textContent = browser.i18n.getMessage('recently_closed_error');
      }
    }
  }

  /**
   * Restore by session ID to keep the tab's history and container. Never load a site's icon or navigate to its URL.
   *
   * @param {tabs.Tab} tab - a closed tab
   * @param {number} lastModified - time the tab was closed, in milliseconds
   * @param {Intl.DateTimeFormat} formatter - localized date and time format
   *
   * @returns {HTMLButtonElement} - the restore button
   */
  static #createButton (tab, lastModified, formatter) {
    const $button = document.createElement('button');
    const $title = document.createElement('strong');
    const $address = document.createElement('span');
    const $time = document.createElement('time');
    const date = new Date(lastModified);
    const url = URL.parse(tab.url);
    const site = url?.host || url?.protocol || '';
    const title = tab.title?.trim() && tab.title !== tab.url ? tab.title : site;

    $button.type = 'button';
    $button.dataset.sessionId = tab.sessionId;
    $button.title = browser.i18n.getMessage('recently_closed_restore', title);
    $title.dir = 'auto';
    $title.textContent = title;
    $address.textContent = title === site ? '' : site;
    $time.dateTime = date.toISOString();
    $time.textContent = formatter.format(date);
    $button.append($title, $address, $time);

    $button.addEventListener('click', async () => {
      $button.disabled = true;

      try {
        await browser.sessions.restore(tab.sessionId);
      }
      catch {
        // The tab may already have been restored in another window.
        await RecentlyClosed.#refresh();
        document.querySelector('[role="status"]').textContent = browser.i18n.getMessage('recently_closed_restore_error');
      }
    });

    return $button;
  }
}
