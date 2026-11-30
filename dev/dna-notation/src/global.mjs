// The renderer as one script for a page (window.DNA), with the yaml reader and the keepforge Kinds inside: no network,
// no module loader. Like Mermaid, it draws the page's <pre class="dna"> and ```dna blocks by itself once the page has
// loaded — unless window.DNA_AUTORUN = false (set before the script) or the script tag says data-autorun="false";
// DNA.run() draws what comes later. It is what a VS Code preview, a Markdown page and the paste-and-see page load.
import * as DNA from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'

DNA.use(keepforge)
globalThis.DNA = { ...DNA }

const script = typeof document !== 'undefined' ? document.currentScript : null
if (script && globalThis.DNA_AUTORUN !== false && script.dataset.autorun !== 'false') {
  const go = () => DNA.run()
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true })
  else go()
}
