import { useLayoutEffect, useRef, type ReactNode, type TableHTMLAttributes } from 'react'

export function DataTable({
  children,
  ...props
}: TableHTMLAttributes<HTMLTableElement> & { children: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null)

  useLayoutEffect(() => {
    const table = ref.current
    if (!table) return
    const labels = [...table.querySelectorAll('thead th')].map((header) => (header.textContent ?? '').trim())
    table.querySelectorAll('tbody tr').forEach((row) => {
      ;[...row.querySelectorAll(':scope > td')].forEach((cell, index) => {
        cell.setAttribute('data-label', labels[index] ?? '')
      })
    })
  })

  return (
    <table ref={ref} {...props}>
      {children}
    </table>
  )
}
