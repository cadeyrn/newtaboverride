'use strict';

/* global Defaults, PermissionHelper, Settings, Theme, Utils */

const DIALOG_CLOSE_ANIMATION_DURATION_IN_MS = 260;
const FIREFOX_VERSION_WITH_ADDRESS_BAR_SELECTION = 163;

class OptionsPage {
  /**
   * DOM elements used throughout the option page
   *
   * @type {object}
   */
  static #$elements = {
    $backgroundColor: document.getElementById('background-color'),
    $backgroundColorOption: document.getElementById('background-color-option'),
    $backgroundColorValue: document.getElementById('background-color-value'),
    $backgroundColorWrapper: document.getElementById('background-color-wrapper'),
    $clearOption: document.getElementById('clear-option'),
    $compactThemeSelect: document.getElementById('compact-theme-select'),
    $contextRuleContainer: document.getElementById('context-rule-container'),
    $contextRuleContainerField: document.getElementById('context-rule-container-field'),
    $contextRuleContainerLabel: document.getElementById('context-rule-container-label'),
    $contextRuleEditor: document.getElementById('context-rule-editor'),
    $contextRuleGroup: document.getElementById('context-rule-group'),
    $contextRuleGroupError: document.getElementById('context-rule-group-error'),
    $contextRuleGroupLabel: document.getElementById('context-rule-group-label'),
    $contextRules: document.getElementById('context-rules'),
    $contextRulesListManagedBadge: document.getElementById('context-rules-list-managed-badge'),
    $contextRulesListTitle: document.getElementById('context-rules-list-title'),
    $contextRulesManagedBadge: document.getElementById('context-rules-managed-badge'),
    $contextRulesOption: document.getElementById('context-rules-option'),
    $contextRuleSave: document.getElementById('context-rule-save'),
    $contextRuleScope: document.getElementById('context-rule-scope'),
    $contextRuleStatus: document.getElementById('context-rule-status'),
    $contextRuleUrl: document.getElementById('context-rule-url'),
    $contextRuleUrlValidationDefault: document.getElementById('context-rule-url-error-default'),
    $contextRuleUrlValidationFile: document.getElementById('context-rule-url-error-file'),
    $deleteContextRuleCancelButton: document.getElementById('delete-context-rule-cancel'),
    $deleteContextRuleConfirmButton: document.getElementById('delete-context-rule-confirm'),
    $deleteContextRuleDialog: document.getElementById('delete-context-rule-dialog'),
    $deleteContextRuleDialogText: document.getElementById('delete-context-rule-dialog-text'),
    $deleteLocalFileCancelButton: document.getElementById('delete-local-file-cancel'),
    $deleteLocalFileConfirmButton: document.getElementById('delete-local-file-confirm'),
    $deleteLocalFileDialog: document.getElementById('delete-local-file-dialog'),
    $feedPermission: document.getElementById('feed-permission-container'),
    $feedPermissionBtn: document.getElementById('feed-permission'),
    $feedPermissionRevoke: document.getElementById('feed-permission-revoke-container'),
    $feedPermissionRevokeBtn: document.getElementById('feed-permission-revoke'),
    $focusOption: document.getElementById('focus-option'),
    $focusWebsite: document.getElementById('focus-website'),
    $homepageOption: document.getElementById('homepage-option'),
    $localFile: document.getElementById('local-file'),
    $localFileDeleteButton: document.getElementById('delete-local-file'),
    $localFileOption: document.getElementById('local-file-option'),
    $managedNotice: document.getElementById('managed-options-notice'),
    $tabPosition: document.getElementById('tab-position'),
    $themeOptionsContainer: document.getElementById('theme-switcher-options'),
    $themeOptions: document.querySelectorAll('[data-theme-option]'),
    $type: document.getElementById('type')
  };

  /**
   * Context-specific URL rules currently stored by the extension
   *
   * @type {{containers: object, groups: object}}
   */
  static #contextRules = { containers: {}, groups: {} };

  /**
   * Standard URL used by the custom URL option when no tab group or container rule matches
   *
   * @type {string}
   */
  static #defaultUrl = '';

  /**
   * Whether the standard URL is controlled by an enterprise policy
   *
   * @type {boolean}
   */
  static #defaultUrlManaged = false;

  /**
   * Whether context-specific URL rules are read-only because of enterprise policies
   *
   * @type {boolean}
   */
  static #contextRulesReadOnly = false;

  /**
   * Available Firefox tab environments, indexed by their cookie store ID
   *
   * @type {Map<string, {colorCode: string, iconUrl: string, name: string}>}
   */
  static #containers = new Map();

  /**
   * Unambiguous colors of currently open named tab groups
   *
   * @type {Map<string, string|null>}
   */
  static #groupColors = new Map();

  /**
   * Register listeners and initialize the option page.
   *
   * @returns {void}
   */
  static bootstrap () {
    document.addEventListener('DOMContentLoaded', OptionsPage.#load);

    PermissionHelper.setupListeners({
      permission: Utils.feedPermission,
      $grantPermissionContainer: OptionsPage.#$elements.$feedPermission,
      $revokePermissionContainer: OptionsPage.#$elements.$feedPermissionRevoke,
      $grantBtn: OptionsPage.#$elements.$feedPermissionBtn,
      $revokeBtn: OptionsPage.#$elements.$feedPermissionRevokeBtn
    });

    OptionsPage.#$elements.$deleteLocalFileDialog.addEventListener('cancel', e => {
      e.preventDefault();
      void OptionsPage.#closeDialog(OptionsPage.#$elements.$deleteLocalFileDialog);
    });
    OptionsPage.#$elements.$deleteLocalFileDialog.addEventListener('close', () => {
      OptionsPage.#$elements.$deleteLocalFileDialog.classList.remove('closing');
    });
    OptionsPage.#$elements.$deleteLocalFileCancelButton.addEventListener('click', () => {
      void OptionsPage.#closeDialog(OptionsPage.#$elements.$deleteLocalFileDialog);
    });
    OptionsPage.#$elements.$deleteLocalFileConfirmButton.addEventListener('click', () => {
      void OptionsPage.#handleLocalFileDeleteConfirmClick();
    });
    OptionsPage.#$elements.$deleteContextRuleDialog.addEventListener('cancel', e => {
      e.preventDefault();
      void OptionsPage.#closeDialog(OptionsPage.#$elements.$deleteContextRuleDialog);
    });
    OptionsPage.#$elements.$deleteContextRuleDialog.addEventListener('close', () => {
      OptionsPage.#$elements.$deleteContextRuleDialog.classList.remove('closing');
      delete OptionsPage.#$elements.$deleteContextRuleDialog.dataset.ruleScope;
      delete OptionsPage.#$elements.$deleteContextRuleDialog.dataset.ruleIdentifier;
      OptionsPage.#$elements.$deleteContextRuleDialogText.textContent = '';
    });
    OptionsPage.#$elements.$deleteContextRuleCancelButton.addEventListener('click', () => {
      void OptionsPage.#closeDialog(OptionsPage.#$elements.$deleteContextRuleDialog);
    });
    OptionsPage.#$elements.$deleteContextRuleConfirmButton.addEventListener('click', () => {
      void OptionsPage.#handleContextRuleDeleteConfirmClick();
    });
    OptionsPage.#$elements.$contextRuleSave.addEventListener('click', () => {
      OptionsPage.#handleContextRuleSaveClick();
    });
    OptionsPage.#$elements.$contextRuleContainer.addEventListener('change', OptionsPage.#updateContextRuleEditor);
    OptionsPage.#$elements.$contextRuleScope.addEventListener('change', OptionsPage.#updateContextRuleEditor);
    OptionsPage.#$elements.$contextRules.addEventListener('click', e => {
      OptionsPage.#handleContextRuleDeleteClick(e);
    });
    OptionsPage.#$elements.$contextRuleGroup.addEventListener('input', () => {
      if (OptionsPage.#$elements.$contextRuleGroup.value.trim()) {
        OptionsPage.#$elements.$contextRuleGroup.removeAttribute('aria-invalid');
        OptionsPage.#$elements.$contextRuleGroup.removeAttribute('aria-describedby');
        OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRuleGroupError, false);
      }
    });
    OptionsPage.#$elements.$contextRuleUrl.addEventListener('input', () => {
      OptionsPage.#$elements.$contextRuleStatus.textContent = '';
      OptionsPage.#validateUrl(OptionsPage.#$elements.$contextRuleScope.value === 'default');
    });
    OptionsPage.#$elements.$contextRuleUrl.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing) {
        return;
      }

      e.preventDefault();
      OptionsPage.#handleContextRuleSaveClick();
    });
    OptionsPage.#$elements.$focusWebsite.addEventListener('change', OptionsPage.#handleFocusWebsiteChange);
    OptionsPage.#$elements.$type.addEventListener('change', OptionsPage.#handleTypeChange);
    OptionsPage.#$elements.$tabPosition.addEventListener('change', OptionsPage.#handleTabPositionChange);
    OptionsPage.#$elements.$backgroundColor.addEventListener('input', OptionsPage.#handleBackgroundColorInput);
    OptionsPage.#$elements.$localFile.addEventListener('change', OptionsPage.#handleLocalFileChange);
    OptionsPage.#$elements.$localFileDeleteButton.addEventListener('click', OptionsPage.#handleLocalFileDeleteClick);

    for (const $themeOption of OptionsPage.#$elements.$themeOptions) {
      $themeOption.addEventListener('click', e => {
        void OptionsPage.#handleThemeChange(e.currentTarget.dataset.themeOption);
      });
    }
    OptionsPage.#$elements.$compactThemeSelect.addEventListener('change', e => {
      void OptionsPage.#handleThemeChange(e.currentTarget.value);
    });

    window.addEventListener('resize', () => {
      OptionsPage.#updateThemeSwitcher(document.documentElement.dataset.theme ?? 'auto');
    });
  }

  /**
   * This method handles the visibility of the subsections of some options.
   *
   * @returns {Promise<void>}
   */
  static async #toggleOptionsDetails () {
    let showHomepageOption = false;
    let showFocusOption = false;
    let showBackgroundColorOption = false;
    let showLocalFileOption = false;
    let showLocalFileDeleteButton = false;
    let showContextRulesOption = false;

    if (OptionsPage.#$elements.$type.options[OptionsPage.#$elements.$type.selectedIndex].value === 'homepage') {
      showHomepageOption = true;
      showFocusOption = true;
    }

    if (OptionsPage.#$elements.$type.options[OptionsPage.#$elements.$type.selectedIndex].value === 'custom_url') {
      showContextRulesOption = true;
      showFocusOption = true;
    }

    if (OptionsPage.#$elements.$type.options[OptionsPage.#$elements.$type.selectedIndex].value === 'local_file') {
      showLocalFileOption = true;
      showFocusOption = true;

      const { local_file } = await browser.storage.local.get({ local_file: Defaults.values.local_file });
      if (local_file) {
        showLocalFileDeleteButton = true;
      }
    }

    if (OptionsPage.#$elements.$type.options[OptionsPage.#$elements.$type.selectedIndex].value === 'background_color') {
      showBackgroundColorOption = true;
      showFocusOption = false;
    }

    if (OptionsPage.#$elements.$type.options[OptionsPage.#$elements.$type.selectedIndex].value === 'feed') {
      showFocusOption = true;
    }

    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$homepageOption, showHomepageOption);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$focusOption, showFocusOption);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$backgroundColorOption, showBackgroundColorOption);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$localFileOption, showLocalFileOption);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$localFileDeleteButton, showLocalFileDeleteButton);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRulesOption, showContextRulesOption);
  }

  /**
   * This method is used to make a DOM element either visible or invisible based on a given condition.
   *
   * @param {HTMLElement} $el - the DOM element which should be visible or hidden
   * @param {boolean} condition - whether the element should be visible or hidden
   *
   * @returns {void}
   */
  static #toggleVisibility ($el, condition) {
    condition ? $el.classList.remove('hidden') : $el.classList.add('hidden');
  }

  /**
   * Close a dialog after the CSS exit transition has finished.
   *
   * @param {HTMLDialogElement} $dialog - the dialog to close
   *
   * @returns {Promise<void>}
   */
  static #closeDialog ($dialog) {
    if (!$dialog.open) {
      return Promise.resolve();
    }

    if ($dialog.classList.contains('closing')) {
      return new Promise(resolve => {
        $dialog.addEventListener('close', resolve, { once: true });
      });
    }

    $dialog.classList.add('closing');

    return new Promise(resolve => {
      let didClose = false;
      const close = () => {
        if (didClose) {
          return;
        }

        didClose = true;
        $dialog.close();
      };

      const onTransitionEnd = e => {
        if (e.target === $dialog && e.propertyName === 'opacity') {
          close();
        }
      };

      window.setTimeout(close, DIALOG_CLOSE_ANIMATION_DURATION_IN_MS);
      $dialog.addEventListener('close', () => {
        $dialog.removeEventListener('transitionend', onTransitionEnd);
        resolve();
      }, { once: true });
      $dialog.addEventListener('transitionend', onTransitionEnd);
    });
  }

  /**
   * Fired when the initial HTML document has been completely loaded and parsed. This method is used to load the
   * current options.
   *
   * @returns {Promise<void>}
   */
  static async #load () {
    const [localSettings, managedSettings, tabPosition, containers, tabGroups, { version }] = await Promise.all([
      browser.storage.local.get(Defaults.values),
      Settings.getManaged(),
      browser.browserSettings.newTabPosition.get({}),
      browser.contextualIdentities.query({}).catch(() => []),
      browser.tabGroups.query({}).catch(() => []),
      browser.runtime.getBrowserInfo()
    ]);
    const option = { ...localSettings, ...managedSettings };
    const managedKeySet = new Set(Object.keys(managedSettings));
    const url = option.url.trim();
    const contextRules = option.context_rules;

    OptionsPage.#contextRules = {
      containers: contextRules?.containers && typeof contextRules.containers === 'object' &&
        !Array.isArray(contextRules.containers) ? contextRules.containers : {},
      groups: contextRules?.groups && typeof contextRules.groups === 'object' &&
        !Array.isArray(contextRules.groups) ? contextRules.groups : {}
    };
    OptionsPage.#defaultUrl = url;
    OptionsPage.#defaultUrlManaged = managedKeySet.has('url');
    OptionsPage.#contextRulesReadOnly = managedKeySet.has('context_rules') || managedKeySet.has('type') ||
      managedKeySet.has('url');

    OptionsPage.#$elements.$focusWebsite.checked = option.focus_website;
    OptionsPage.#$elements.$type.querySelector('[value="' + option.type + '"]').selected = true;
    OptionsPage.#$elements.$tabPosition.querySelector('[value="' + tabPosition.value + '"]').selected = true;
    OptionsPage.#$elements.$backgroundColor.value = option.background_color;
    OptionsPage.#updateThemeSwitcher(Theme.apply(option.theme));
    OptionsPage.#updateBackgroundColorPreview(option.background_color);
    OptionsPage.#$elements.$type.disabled = managedKeySet.has('type');
    OptionsPage.#$elements.$focusWebsite.disabled = managedKeySet.has('focus_website');
    OptionsPage.#$elements.$backgroundColor.disabled = managedKeySet.has('background_color');
    OptionsPage.#$elements.$contextRulesOption.classList.toggle(
      'managed-option',
      OptionsPage.#defaultUrlManaged || OptionsPage.#contextRulesReadOnly
    );
    OptionsPage.#toggleVisibility(
      OptionsPage.#$elements.$contextRulesManagedBadge,
      OptionsPage.#defaultUrlManaged || OptionsPage.#contextRulesReadOnly
    );
    OptionsPage.#toggleVisibility(
      OptionsPage.#$elements.$contextRulesListManagedBadge,
      managedKeySet.has('context_rules')
    );
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$managedNotice, managedKeySet.size > 0);
    OptionsPage.#toggleVisibility(
      OptionsPage.#$elements.$clearOption,
      Number.parseInt(version, 10) < FIREFOX_VERSION_WITH_ADDRESS_BAR_SELECTION
    );

    for (const $managedOption of document.querySelectorAll('[data-managed-key]')) {
      const isManaged = managedKeySet.has($managedOption.getAttribute('data-managed-key'));

      $managedOption.classList.toggle('managed-option', isManaged);
      OptionsPage.#toggleVisibility($managedOption.querySelector('.managed-badge'), isManaged);
    }

    await OptionsPage.#toggleOptionsDetails();
    OptionsPage.#loadContextRuleTargets(containers, tabGroups);
    OptionsPage.#renderContextRules();

    if (option.type === 'feed') {
      await PermissionHelper.testPermission(
        Utils.feedPermission,
        OptionsPage.#$elements.$feedPermission,
        OptionsPage.#$elements.$feedPermissionRevoke
      );
    }
  }

  /**
   * Persist the focus setting when the user toggles it.
   *
   * @param {Event} e - event
   *
   * @returns {void}
   */
  static #handleFocusWebsiteChange (e) {
    void browser.storage.local.set({ focus_website: e.target.checked });
  }

  /**
   * Persist and apply the selected settings interface theme.
   *
   * @param {string} theme - selected theme
   *
   * @returns {Promise<void>}
   */
  static async #handleThemeChange (theme) {
    OptionsPage.#updateThemeSwitcher(await Theme.save(theme));
  }

  /**
   * Mark the currently selected theme in the header switcher.
   *
   * @param {string} theme - active theme
   *
   * @returns {void}
   */
  static #updateThemeSwitcher (theme) {
    let $activeThemeOption = null;

    OptionsPage.#$elements.$compactThemeSelect.value = theme;

    for (const $themeOption of OptionsPage.#$elements.$themeOptions) {
      const isActive = $themeOption.dataset.themeOption === theme;

      $themeOption.setAttribute(
        'aria-pressed',
        String(isActive)
      );

      if (isActive) {
        $activeThemeOption = $themeOption;
      }
    }

    if (!$activeThemeOption) {
      return;
    }

    const { $themeOptionsContainer } = OptionsPage.#$elements;

    $themeOptionsContainer.style.setProperty(
      '--theme-switcher-active-left',
      $activeThemeOption.offsetLeft + 'px'
    );
    $themeOptionsContainer.style.setProperty(
      '--theme-switcher-active-width',
      $activeThemeOption.offsetWidth + 'px'
    );

    if (!$themeOptionsContainer.classList.contains('theme-switcher-ready')) {
      window.requestAnimationFrame(() => {
        $themeOptionsContainer.classList.add('theme-switcher-ready');
      });
    }
  }

  /**
   * Persist the selected type and update the related UI.
   *
   * @param {Event} e - event
   *
   * @returns {void}
   */
  static #handleTypeChange (e) {
    if (e.target.value === 'feed') {
      void PermissionHelper.testPermission(
        Utils.feedPermission,
        OptionsPage.#$elements.$feedPermission,
        OptionsPage.#$elements.$feedPermissionRevoke
      );
    }
    else {
      OptionsPage.#$elements.$feedPermission.classList.add('hidden');
      OptionsPage.#$elements.$feedPermissionRevoke.classList.add('hidden');
    }

    void browser.storage.local.set({ type: e.target.value });
    void OptionsPage.#toggleOptionsDetails();
  }

  /**
   * Persist the selected tab position.
   *
   * @param {Event} e - event
   *
   * @returns {void}
   */
  static #handleTabPositionChange (e) {
    void browser.browserSettings.newTabPosition.set({ value: e.target.value });
  }

  /**
   * Validate a URL and update the inline validation state of its input field.
   *
   * @param {boolean} allowEmpty - whether an empty value is valid
   *
   * @returns {string|null} - sanitized URL, or null if the value is invalid
   */
  static #validateUrl (allowEmpty) {
    const {
      $contextRuleUrl: $input,
      $contextRuleUrlValidationDefault: $defaultError,
      $contextRuleUrlValidationFile: $fileError
    } = OptionsPage.#$elements;
    let url = $input.value.trim();
    let $error = null;

    if (!(url === '' && allowEmpty) && !Utils.uriRegex.test(url)) {
      if (url.startsWith('file://')) {
        $error = $fileError;
      }
      else if (Utils.protocolRegex.test(url) || url === '') {
        $error = $defaultError;
      }
      else {
        url = 'https://' + url;
      }
    }

    OptionsPage.#toggleVisibility($defaultError, $error === $defaultError);
    OptionsPage.#toggleVisibility($fileError, $error === $fileError);

    if ($error) {
      $input.setAttribute('aria-invalid', 'true');
      $input.setAttribute('aria-describedby', $error.id);
    }
    else {
      $input.removeAttribute('aria-invalid');
      $input.removeAttribute('aria-describedby');
    }

    return $error ? null : url;
  }

  /**
   * Populate the Firefox tab environments and tab group colors used by the rule editor.
   *
   * @param {contextualIdentities.ContextualIdentity[]} containers - available Firefox tab environments
   * @param {tabGroups.TabGroup[]} tabGroups - currently open Firefox tab groups
   *
   * @returns {void}
   */
  static #loadContextRuleTargets (containers, tabGroups) {
    const scopes = [
      { message: 'context_rules_scope_default', value: 'default' },
      { message: 'context_rules_scope_container', value: 'containers' },
      { message: 'context_rules_scope_group', value: 'groups' }
    ];

    for (const scope of scopes) {
      const $option = document.createElement('option');

      $option.value = scope.value;
      $option.textContent = browser.i18n.getMessage(scope.message);
      OptionsPage.#$elements.$contextRuleScope.appendChild($option);
    }

    OptionsPage.#containers.clear();
    OptionsPage.#$elements.$contextRuleContainer.textContent = '';

    containers.sort((a, b) => a.name.localeCompare(b.name));

    for (const container of containers) {
      const $option = document.createElement('option');

      $option.value = container.cookieStoreId;
      $option.textContent = container.name;
      OptionsPage.#$elements.$contextRuleContainer.appendChild($option);
      OptionsPage.#containers.set(container.cookieStoreId, {
        colorCode: container.colorCode,
        iconUrl: container.iconUrl,
        name: container.name
      });
    }

    if (OptionsPage.#$elements.$contextRuleContainer.options.length === 0) {
      const $option = document.createElement('option');

      $option.textContent = browser.i18n.getMessage('context_rules_container_none');
      $option.disabled = true;
      OptionsPage.#$elements.$contextRuleContainer.appendChild($option);
    }

    OptionsPage.#groupColors.clear();

    for (const group of tabGroups) {
      if (group.title) {
        if (!OptionsPage.#groupColors.has(group.title)) {
          OptionsPage.#groupColors.set(group.title, group.color);
        }
        else if (OptionsPage.#groupColors.get(group.title) !== group.color) {
          OptionsPage.#groupColors.set(group.title, null);
        }
      }
    }

    OptionsPage.#updateContextRuleEditor();
  }

  /**
   * Update the visible target field and available actions for the selected rule scope.
   *
   * @returns {void}
   */
  static #updateContextRuleEditor () {
    const scope = OptionsPage.#$elements.$contextRuleScope.value;
    const isDefaultRule = scope === 'default';
    const isContainerRule = scope === 'containers';
    const isGroupRule = scope === 'groups';
    const isReadOnly = isDefaultRule ? OptionsPage.#defaultUrlManaged : OptionsPage.#contextRulesReadOnly;
    let url = '';

    if (isDefaultRule) {
      url = OptionsPage.#defaultUrl;
    }
    else if (isContainerRule) {
      url = OptionsPage.#contextRules.containers[OptionsPage.#$elements.$contextRuleContainer.value] || '';
    }

    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRuleContainerLabel, isContainerRule);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRuleContainerField, isContainerRule);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRuleGroupLabel, isGroupRule);
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRuleGroup, isGroupRule);
    OptionsPage.#$elements.$contextRuleEditor.classList.toggle('default-rule', isDefaultRule);
    OptionsPage.#$elements.$contextRuleUrl.value = url;
    OptionsPage.#$elements.$contextRuleScope.disabled = OptionsPage.#contextRulesReadOnly;
    OptionsPage.#$elements.$contextRuleContainer.disabled = OptionsPage.#contextRulesReadOnly;
    OptionsPage.#$elements.$contextRuleGroup.disabled = OptionsPage.#contextRulesReadOnly;
    OptionsPage.#$elements.$contextRuleUrl.disabled = isReadOnly;

    OptionsPage.#validateUrl(true);
    OptionsPage.#$elements.$contextRuleGroup.removeAttribute('aria-invalid');
    OptionsPage.#$elements.$contextRuleGroup.removeAttribute('aria-describedby');
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$contextRuleGroupError, false);
    OptionsPage.#$elements.$contextRuleStatus.textContent = '';
    OptionsPage.#$elements.$contextRuleSave.disabled = isReadOnly || (isContainerRule &&
      OptionsPage.#$elements.$contextRuleContainer.value === '');
  }

  /**
   * Save or replace a URL rule.
   *
   * @returns {void}
   */
  static #handleContextRuleSaveClick () {
    const {
      $contextRuleGroup,
      $contextRuleGroupError,
      $contextRuleScope,
      $contextRuleStatus,
      $contextRuleUrl
    } = OptionsPage.#$elements;
    const scope = $contextRuleScope.value;
    const url = OptionsPage.#validateUrl(scope === 'default');

    if (url === null) {
      if (document.activeElement === $contextRuleUrl) {
        // Enter in the URL field does not move focus, so announce the error separately.
        const $error = document.getElementById($contextRuleUrl.getAttribute('aria-describedby'));

        $contextRuleStatus.replaceChildren($error.textContent);
      }
      else {
        $contextRuleUrl.focus();
      }

      return;
    }

    if (scope === 'default') {
      OptionsPage.#defaultUrl = url;
      OptionsPage.#$elements.$contextRuleUrl.value = url;
      void browser.storage.local.set({ url });
      OptionsPage.#renderContextRules();

      return;
    }

    let $target = $contextRuleGroup;

    if (scope === 'containers') {
      $target = OptionsPage.#$elements.$contextRuleContainer;
    }

    const identifier = $target.value.trim();

    if (!identifier) {
      if (scope === 'groups') {
        OptionsPage.#toggleVisibility($contextRuleGroupError, true);
        $contextRuleGroup.setAttribute('aria-invalid', 'true');
        $contextRuleGroup.setAttribute('aria-describedby', $contextRuleGroupError.id);
      }
      $target.focus();

      return;
    }

    const rulesForScope = Object.fromEntries([
      ...Object.entries(OptionsPage.#contextRules[scope]),
      [identifier, url]
    ]);

    OptionsPage.#contextRules = {
      containers: { ...OptionsPage.#contextRules.containers },
      groups: { ...OptionsPage.#contextRules.groups },
      [scope]: rulesForScope
    };

    void browser.storage.local.set({ context_rules: OptionsPage.#contextRules });

    if (scope === 'groups') {
      OptionsPage.#$elements.$contextRuleGroup.value = '';
    }

    OptionsPage.#updateContextRuleEditor();
    OptionsPage.#renderContextRules();
  }

  /**
   * Remove a context-specific URL rule selected from the rule list.
   *
   * @param {Event} e - click event from the rule list
   *
   * @returns {void}
   */
  static #handleContextRuleDeleteClick (e) {
    const $button = e.target.closest('button[data-rule-scope]');

    if (!$button) {
      return;
    }

    OptionsPage.#$elements.$deleteContextRuleDialog.dataset.ruleScope = $button.dataset.ruleScope;
    OptionsPage.#$elements.$deleteContextRuleDialog.dataset.ruleIdentifier = $button.dataset.ruleIdentifier;
    const placeholder = '__RULE_LABEL__';
    const [messageStart, messageEnd] = browser.i18n.getMessage(
      'context_rules_delete_confirmation',
      [placeholder]
    ).split(placeholder);
    const $ruleLabel = document.createElement('strong');

    $ruleLabel.textContent = $button.dataset.ruleLabel;
    OptionsPage.#$elements.$deleteContextRuleDialogText.replaceChildren(messageStart, $ruleLabel, messageEnd);
    OptionsPage.#$elements.$deleteContextRuleDialog.showModal();
  }

  /**
   * Remove the selected context-specific URL rule after confirmation.
   *
   * @returns {Promise<void>}
   */
  static async #handleContextRuleDeleteConfirmClick () {
    const { ruleScope, ruleIdentifier } = OptionsPage.#$elements.$deleteContextRuleDialog.dataset;
    const { $contextRules, $contextRulesListTitle, $contextRuleUrl, $deleteContextRuleDialog } = OptionsPage.#$elements;
    const buttonSelector = '.context-rule-delete:not(:disabled)';
    const deletedIndex = Array.from($contextRules.querySelectorAll(buttonSelector)).findIndex(
      $button => $button.dataset.ruleScope === ruleScope && $button.dataset.ruleIdentifier === ruleIdentifier
    );

    if (ruleScope === 'default') {
      OptionsPage.#defaultUrl = '';
      await browser.storage.local.set({ url: '' });
      OptionsPage.#updateContextRuleEditor();
    }
    else {
      const rulesForScope = { ...OptionsPage.#contextRules[ruleScope] };

      delete rulesForScope[ruleIdentifier];
      OptionsPage.#contextRules = {
        ...OptionsPage.#contextRules,
        [ruleScope]: rulesForScope
      };

      await browser.storage.local.set({ context_rules: OptionsPage.#contextRules });

      if (ruleScope === 'containers' && OptionsPage.#$elements.$contextRuleScope.value === ruleScope &&
        OptionsPage.#$elements.$contextRuleContainer.value === ruleIdentifier) {
        OptionsPage.#updateContextRuleEditor();
      }
    }

    OptionsPage.#renderContextRules();
    await OptionsPage.#closeDialog($deleteContextRuleDialog);

    // The original button was removed when the rule list was rebuilt.
    const $nextButton = $contextRules.querySelectorAll(buttonSelector).item(deletedIndex);
    const $focusTarget = $nextButton ?? ($contextRuleUrl.disabled ? $contextRulesListTitle : $contextRuleUrl);

    $focusTarget.focus();
  }

  /**
   * Render the standard URL first, followed by context-specific URL rules in precedence order.
   *
   * @returns {void}
   */
  static #renderContextRules () {
    const rules = [
      {
        identifier: '',
        label: browser.i18n.getMessage('context_rules_scope_default'),
        priority: 0,
        scope: 'default',
        url: OptionsPage.#defaultUrl
      }
    ];

    for (const [identifier, url] of Object.entries(OptionsPage.#contextRules.containers)) {
      const container = OptionsPage.#containers.get(identifier);

      rules.push({
        color: container?.colorCode || '',
        identifier,
        icon: container?.iconUrl || '',
        label: container?.name || identifier,
        priority: 2,
        scope: 'containers',
        url
      });
    }

    for (const [identifier, url] of Object.entries(OptionsPage.#contextRules.groups)) {
      rules.push({
        color: OptionsPage.#groupColors.get(identifier) || '',
        identifier,
        label: identifier,
        priority: 1,
        scope: 'groups',
        url
      });
    }

    rules.sort((a, b) => a.priority - b.priority || a.label.localeCompare(b.label));
    OptionsPage.#$elements.$contextRules.textContent = '';

    const $fragment = document.createDocumentFragment();
    const $lists = new Map();

    for (const rule of rules) {
      const $listItem = document.createElement('li');
      const $description = document.createElement('div');
      const $heading = document.createElement('div');
      const $name = document.createElement('strong');
      const $url = document.createElement('span');
      let scopeLabel = browser.i18n.getMessage('context_rules_scope_default');

      if (!$lists.has(rule.scope)) {
        const $list = document.createElement('ul');

        $list.className = 'context-rules-list';
        $lists.set(rule.scope, $list);

        if (rule.scope === 'default') {
          $fragment.appendChild($list);
        }
        else {
          const $section = document.createElement('section');
          const $sectionTitle = document.createElement('h5');
          let titleMessage = 'context_rules_list_containers';

          if (rule.scope === 'groups') {
            titleMessage = 'context_rules_list_groups';
          }

          $section.className = 'context-rules-section';
          $sectionTitle.className = 'context-rules-section-title';
          $sectionTitle.textContent = browser.i18n.getMessage(titleMessage);
          $section.append($sectionTitle, $list);
          $fragment.appendChild($section);
        }
      }

      if (rule.scope === 'containers') {
        scopeLabel = browser.i18n.getMessage('context_rules_scope_container');
      }
      else if (rule.scope === 'groups') {
        scopeLabel = browser.i18n.getMessage('context_rules_scope_group');
      }

      $listItem.className = 'context-rule';
      $description.className = 'context-rule-description';
      $heading.className = 'context-rule-heading';
      $name.className = 'context-rule-name';
      $name.textContent = rule.scope === 'default' ? scopeLabel : rule.label;

      $url.textContent = rule.url || browser.i18n.getMessage('context_rules_default_empty');

      if (rule.scope === 'default') {
        $listItem.classList.add('default-rule');
        $heading.appendChild($name);
      }
      else {
        const $indicator = document.createElement('span');

        $indicator.className = 'context-rule-indicator context-rule-color';
        $indicator.setAttribute('aria-hidden', 'true');

        if (rule.icon) {
          $indicator.className = 'context-rule-indicator context-rule-icon';
          $indicator.style.maskImage = 'url("' + rule.icon + '")';
        }

        if (rule.color) {
          $listItem.classList.add('has-rule-color');

          if (rule.scope === 'groups') {
            $listItem.dataset.ruleColor = rule.color;
          }
          else {
            $listItem.style.setProperty('--context-rule-color', rule.color);
          }
        }

        $heading.append($indicator, $name);
      }

      $description.append($heading, $url);
      $listItem.appendChild($description);

      if (rule.scope !== 'default' || rule.url) {
        const $deleteButton = document.createElement('button');

        $deleteButton.type = 'button';
        $deleteButton.className = 'context-rule-delete';
        $deleteButton.dataset.ruleLabel = rule.scope === 'default' ? scopeLabel : scopeLabel + ': ' + rule.label;
        $deleteButton.dataset.ruleScope = rule.scope;
        $deleteButton.dataset.ruleIdentifier = rule.identifier;
        $deleteButton.textContent = browser.i18n.getMessage('context_rules_delete');
        $deleteButton.disabled = rule.scope === 'default' ? OptionsPage.#defaultUrlManaged : OptionsPage.#contextRulesReadOnly;
        $listItem.appendChild($deleteButton);
      }

      $lists.get(rule.scope).appendChild($listItem);
    }

    OptionsPage.#$elements.$contextRules.appendChild($fragment);
  }

  /**
   * Persist the selected background color.
   *
   * @param {Event} e - event
   *
   * @returns {void}
   */
  static #handleBackgroundColorInput (e) {
    OptionsPage.#updateBackgroundColorPreview(e.target.value);
    void browser.storage.local.set({ background_color: e.target.value });
  }

  /**
   * Update the visual color field with the selected hex code and a readable text color.
   *
   * @param {string} hexColor - the selected color
   *
   * @returns {void}
   */
  static #updateBackgroundColorPreview (hexColor) {
    const normalizedHexColor = hexColor.toLowerCase();

    OptionsPage.#$elements.$backgroundColorValue.textContent = normalizedHexColor;
    OptionsPage.#$elements.$backgroundColorWrapper.style.setProperty('--background-color-preview', normalizedHexColor);
  }

  /**
   * Store the selected local file content.
   *
   * @returns {void}
   */
  static #handleLocalFileChange () {
    const reader = new FileReader();

    reader.readAsText(OptionsPage.#$elements.$localFile.files[0]);
    reader.addEventListener('loadend', async () => {
      const file = reader.result;

      await browser.storage.local.set({ local_file: file });
      OptionsPage.#toggleVisibility(OptionsPage.#$elements.$localFileDeleteButton, true);
    });
  }

  /**
   * Delete the stored local file content after confirmation.
   *
   * @returns {void}
   */
  static #handleLocalFileDeleteClick () {
    OptionsPage.#$elements.$deleteLocalFileDialog.showModal();
  }

  /**
   * Delete the stored local file content after confirmation.
   *
   * @returns {Promise<void>}
   */
  static async #handleLocalFileDeleteConfirmClick () {
    await browser.storage.local.set({ local_file: '' });
    OptionsPage.#$elements.$localFile.value = '';
    OptionsPage.#toggleVisibility(OptionsPage.#$elements.$localFileDeleteButton, false);
    await OptionsPage.#closeDialog(OptionsPage.#$elements.$deleteLocalFileDialog);
    OptionsPage.#$elements.$localFile.focus();
  }
}

OptionsPage.bootstrap();
