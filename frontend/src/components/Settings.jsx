import { Tab, Tabs } from 'react-bootstrap'
import ActivityHistory from './ActivityHistory'
import Users from './Users'

export default function Settings({ currentUser, onSessionUpdated }) {
  return <Tabs id='settings-tabs' defaultActiveKey='activity' className='settings-tabs mb-3' mountOnEnter unmountOnExit>
    <Tab eventKey='activity' title={<><i className='bi bi-journal-text me-2' />Historique d’activité</>}>
      <ActivityHistory />
    </Tab>
    <Tab eventKey='users' title={<><i className='bi bi-people me-2' />Utilisateurs</>}>
      <Users currentUser={currentUser} onSessionUpdated={onSessionUpdated} />
    </Tab>
  </Tabs>
}
