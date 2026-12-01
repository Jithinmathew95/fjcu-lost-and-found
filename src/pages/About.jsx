import PageBand from '../components/PageBand'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'

export default function About() {
  const { t, lang } = useI18n()
  usePageTitle(t('about'))
  const copy = lang === 'zh'
    ? {
      problem: '拾獲的物品散在不同辦公室，名單更新得慢，而且多半只能親自去認領。學生常常不知道東西在哪一間辦公室。',
      users: '學生搜尋並認領。拾獲的人用照片刊登，並選擇送交的辦公室。拾物處審核證明、預約領取，並在物品交還後標為已歸還。',
      differ: '這個網站讓任何人先搜尋，刊登可以立刻完成，認領在線上附上證明，狀態會即時顯示為待領、認領中或已歸還。它是教學示範，不是輔大官方的失物招領服務。',
    }
    : {
      problem: 'Found items are scattered across offices, lists go up late, and claims usually happen only in person. Students often do not know which office is holding something.',
      users: 'A student searches and claims. A finder posts with a photo and chooses the drop-off office. Desk staff review the proof, book the pickup, and mark the item returned.',
      differ: 'This site lets anyone search first, posts go up immediately, claims happen online with proof, and the status stays live: Open, Claimed, or Returned. It is a teaching demonstration, not the official FJU lost and found service.',
    }

  return (
    <>
    <PageBand title={t('about')} intro={t('aboutIntro')} />
    <div className="wrap section">
      <div className="prose">
        <h2>{t('problemTitle')}</h2>
        <p>{copy.problem}</p>
        <h2>{t('usersTitle')}</h2>
        <p>{copy.users}</p>
        <h2>{t('differTitle')}</h2>
        <p>{copy.differ}</p>
      </div>
    </div>
    </>
  )
}
