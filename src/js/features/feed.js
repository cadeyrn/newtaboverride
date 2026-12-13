'use strict';

/* global FeedReader */

class Feed {
  /**
   * Element containing the loading animation
   *
   * @type {HTMLElement}
   */
  static #$throbber = document.getElementById('throbber');

  /**
   * Live region for the loading, empty and error states
   *
   * @type {HTMLElement}
   */
  static #$status = document.getElementById('feed-status');

  /**
   * Optional permission required to load the external feed
   *
   * @type {object}
   */
  static #permission = { origins: ['https://www.soeren-hentzschel.at/*'] };

  /**
   * Feed URL used for the news view
   *
   * @type {string}
   */
  static #url = 'https://www.soeren-hentzschel.at/feed/';

  /**
   * Info box shown when the feed permission is missing
   *
   * @type {HTMLElement}
   */
  static #$permissionNeeded = document.getElementById('permission-needed');

  /**
   * This method checks if the permission is granted to read the feed. If so, it reads the feed, otherwise it shows
   * an error message and a link to the option page.
   *
   * @returns {Promise<void>}
   */
  static async init () {
    const $status = Feed.#$status;

    $status.textContent = browser.i18n.getMessage('feed_loading');

    try {
      if (!await browser.permissions.contains(Feed.#permission)) {
        $status.parentElement.classList.add('hidden');
        Feed.#$permissionNeeded.classList.remove('hidden');

        return;
      }

      const items = await FeedReader.getFeedItems(Feed.#url);

      if (items.length) {
        Feed.#readFeedItems(items);
        $status.parentElement.classList.add('visually-hidden');
        $status.textContent = browser.i18n.getMessage('feed_loaded');
      }
      else {
        $status.textContent = browser.i18n.getMessage('feed_empty');
      }
    }
    catch {
      $status.textContent = browser.i18n.getMessage('feed_error');
    }
    finally {
      Feed.#$throbber.remove();
    }
  }

  /**
   * This method is used to read the news feed defined in FEED_URL.
   *
   * @param {object[]} items - an array with feed items
   *
   * @returns {void}
   */
  static #readFeedItems (items) {
    const $feedItems = document.getElementById('feed-items');
    const itemsLength = items.length;

    for (let i = 0; i < itemsLength; i++) {
      const date = new Date(items[i].pubDate);
      const dateAsString = date.getDate() + '.' + (date.getMonth() + 1) + '.' + date.getFullYear();

      // strip HTML from description
      let description = items[i].description.replace(/<(?:.|\n)*?>/gm, '');

      // remove last paragraph from soeren-hentzschel.at feed
      description = description.replace(/(.*)\s*Der Beitrag.* erschien zuerst auf.*/, '$1');

      const $fragment = document.createDocumentFragment();

      const $listItem = document.createElement('li');
      $fragment.appendChild($listItem);

      const $publishedAt = document.createElement('small');
      $listItem.appendChild($publishedAt);
      const text1 = document.createTextNode(browser.i18n.getMessage('feed_published_at') + ' ' + dateAsString);
      $publishedAt.appendChild(text1);

      let { link } = items[i];
      const hasValidWebLink = link.startsWith('https://') && URL.canParse(link);
      const $title = document.createElement('h3');

      $title.lang = 'de';
      $title.textContent = items[i].title;
      $listItem.appendChild($title);

      if (hasValidWebLink) {
        const url = new URL(link);
        url.searchParams.set('utm_campaign', 'webext');
        url.searchParams.set('utm_term', 'newtaboverride');
        link = url.toString();

        const $titleLink = document.createElement('a');
        $titleLink.setAttribute('href', link);
        $titleLink.setAttribute('target', '_blank');
        $titleLink.setAttribute('rel', 'noopener');
        $titleLink.textContent = items[i].title;
        $title.replaceChildren($titleLink);
      }

      const $description = document.createElement('p');
      $description.lang = 'de';
      $listItem.appendChild($description);
      const text3 = document.createTextNode(description);
      $description.appendChild(text3);

      if (hasValidWebLink) {
        const $readMoreLink = document.createElement('a');
        $readMoreLink.setAttribute('href', link);
        $readMoreLink.className = 'button readmore-button';
        $readMoreLink.setAttribute('target', '_blank');
        $readMoreLink.setAttribute('rel', 'noopener');
        $listItem.appendChild($readMoreLink);

        $readMoreLink.append(browser.i18n.getMessage('feed_read_more'));
        const $articleContext = document.createElement('span');

        $articleContext.className = 'visually-hidden';
        $articleContext.lang = 'de';
        $articleContext.textContent = ': ' + items[i].title;
        $readMoreLink.appendChild($articleContext);
      }

      $feedItems.appendChild($fragment);
    }
  }
}

void Feed.init();
