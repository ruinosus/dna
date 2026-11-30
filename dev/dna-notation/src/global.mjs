// The renderer as one script for a page (window.DNA), with the yaml reader and the keepforge Kinds inside: no network,
// no module loader. It is what a VS Code preview, a Markdown page and the paste-and-see page load.
import * as DNA from '@ruinosus/dna-render'
import keepforge from '@ruinosus/keepforge-kinds'

DNA.use(keepforge)
globalThis.DNA = { ...DNA }
