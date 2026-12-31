'use strict'

const resultUrl = '__RESULT_URL__'

async function waitFor (description, check) {
  const end = Date.now() + 8000
  while (Date.now() < end) {
    const value = await check()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error('Timed out waiting for ' + description)
}

async function run () {
  const { tabs, sessions, storage, runtime, extension } = browser
  const newTab = runtime.getURL('html/newtab.html')

  await runtime.openOptionsPage()
  const options = await waitFor('settings', () => extension.getViews({ type: 'tab' }).find(win =>
    win.document.querySelector('#type')?.value === 'custom_url'))
  const select = options.document.getElementById('type')
  select.value = 'recently_closed'
  if (!select.value) throw new Error('No recently closed tabs option')
  select.dispatchEvent(new options.Event('change'))
  await waitFor('settings to persist', async () => (await storage.local.get('type')).type === 'recently_closed')

  for (const focus of [false, true]) {
    await storage.local.set({ focus_website: focus })
    const url = new URL(resultUrl).origin + (focus ? '/focus' : '/default')
    const start = url + '/start'
    const page = await tabs.create({ url: start })
    await waitFor('first page', async () => (await tabs.get(page.id)).title === 'First page')
    await tabs.update(page.id, { url })
    await waitFor('second page', async () => (await tabs.get(page.id)).title === 'Sample <em>tab</em>')
    await tabs.remove(page.id)
    await waitFor('Firefox to record the closed tab', async () =>
      (await sessions.getRecentlyClosed()).some(item => item.tab?.url === url))

    // Let Firefox load the override itself, including the replacement tab for website focus.
    await tabs.create({})
    const view = await waitFor('new tab view', () => extension.getViews({ type: 'tab' }).find(win =>
      win.location.href === newTab + (focus ? '?focus-recently-closed' : '') && win.document.querySelector('li button')))
    const { document } = view
    await waitFor('expected document focus: ' + focus, () => document.hasFocus() === focus)
    if (document.querySelector('li em')) throw new Error('The tab title was parsed as HTML')
    const buttons = document.querySelectorAll('li button')
    if (buttons.length !== 1 || !buttons[0].textContent.includes('Sample <em>tab</em>')) {
      throw new Error('Expected only the closed fixture tab')
    }
    await waitFor('temporary tab cleanup', async () =>
      !(await sessions.getRecentlyClosed()).some(item => item.tab?.url === newTab))

    document.querySelector('li button').click()
    const restored = await waitFor('tab restoration', async () =>
      (await tabs.query({})).find(tab => tab.url === url && tab.status === 'complete'))
    await waitFor('live list update', () => !document.querySelector('li button') &&
      document.querySelector('[role="status"]').textContent === browser.i18n.getMessage('recently_closed_empty'))
    await tabs.goBack(restored.id)
    await waitFor('restored history', async () => (await tabs.get(restored.id)).url === start)
  }
}

browser.runtime.onInstalled.addListener(async () => {
  try {
    await run()
    await fetch(resultUrl, { method: 'POST', body: '' })
  }
  catch (error) {
    await fetch(resultUrl, { method: 'POST', body: String(error) + ' ' + error.stack })
  }
})
