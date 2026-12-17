import { PageHead } from '../../components/ui'

export function PrivacyPage() {
  return (
    <>
      <PageHead title="Privasi" />
      <div className="card max-w-2xl space-y-3 text-sm">
        <p>PKL Companion menyimpan seluruh catatan <strong>hanya di IndexedDB browser perangkat ini</strong>. Tidak ada server, akun, analitik, maupun pelacakan. Tidak ada data yang dikirim keluar.</p>
        <p>Data bersifat <strong>per perangkat dan per browser</strong>. Menginstal aplikasi di perangkat lain tidak membagikan data. Pindahkan lewat Export/Import di menu Data.</p>
        <p><strong>Penyimpanan browser bukan pengganti backup.</strong> Membersihkan data situs, mode privat, atau mereset browser dapat menghapus semua catatan. Lakukan backup JSON secara berkala dan simpan di tempat lain.</p>
        <p>Jangan menyimpan kredensial perusahaan, kata sandi, atau API key di catatan. Berkas backup berisi catatanmu dalam teks biasa (tidak terenkripsi); jaga seperti dokumen pribadi.</p>
        <p>Teks yang kamu tulis ditampilkan sebagai teks biasa, tidak pernah dijalankan sebagai HTML. Berkas impor divalidasi ketat sebelum dipakai.</p>
      </div>
    </>
  )
}
