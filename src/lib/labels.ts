const L: Record<string, string> = {
  Development: 'Pengembangan', Learning: 'Belajar', Research: 'Riset', 'IT Support': 'Dukungan TI', Meeting: 'Rapat',
  Documentation: 'Dokumentasi', Administrative: 'Administrasi', Other: 'Lainnya',
  Planned: 'Direncanakan', 'In Progress': 'Berjalan', Completed: 'Selesai', Blocked: 'Terhambat',
  'Not Started': 'Belum Mulai', 'On Hold': 'Ditahan', Cancelled: 'Dibatalkan',
  Low: 'Rendah', Medium: 'Sedang', High: 'Tinggi',
  Programming: 'Pemrograman', Database: 'Basis Data', Networking: 'Jaringan', Infrastructure: 'Infrastruktur', DevOps: 'DevOps',
  'Mobile Development': 'Pengembangan Mobile', 'Data Analysis': 'Analisis Data', 'Software Engineering': 'Rekayasa Perangkat Lunak',
}
export const t = (v: string) => L[v] ?? v

export const LEVELS = ['', 'Baru kenal', 'Paham sedikit', 'Cukup paham', 'Paham', 'Menguasai']

export const KIND_LABEL = { activities: 'Aktivitas', tasks: 'Tugas', learning_entries: 'Catatan belajar', weekly_reviews: 'Review mingguan' } as const
