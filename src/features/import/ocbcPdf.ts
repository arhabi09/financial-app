import { getDocument, GlobalWorkerOptions, PasswordResponses } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { parseOcbc, StatementError, type Fragment } from './ocbcStatement'

GlobalWorkerOptions.workerSrc = workerUrl

export async function extractOcbc(bytes: ArrayBuffer, password?: string) {
  const task = getDocument({
    data: bytes,
    password,
    verbosity: 0,
    useWorkerFetch: false,
    useWasm: false,
    disableFontFace: true,
    stopAtErrors: true,
  })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 100) throw new StatementError('limit')
    const pages: Fragment[][] = []
    let count = 0
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index)
      const fragments: Fragment[] = []
      const { items } = await page.getTextContent()
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue
        if (++count > 150000) throw new StatementError('limit')
        fragments.push({ text: item.str, x: item.transform[4], y: item.transform[5] })
      }
      pages.push(fragments)
      page.cleanup()
    }
    return parseOcbc(pages)
  } catch (error) {
    if (error instanceof StatementError) throw error
    if (error instanceof Error && error.name === 'PasswordException' && 'code' in error)
      throw new StatementError(error.code === PasswordResponses.NEED_PASSWORD ? 'locked' : 'wrong')
    throw new StatementError('unreadable')
  } finally {
    await task.destroy()
  }
}
