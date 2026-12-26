import {flushSync} from 'react-dom'
import {createRoot} from 'react-dom/client'
import {connect} from '@host/plugin-sdk'
import {applyTheme} from '@host/renderer/src/theme'
import '@host/renderer/src/styles/base.css'
import '@host/renderer/src/styles/app.css'
import {App} from './App'
import './styles.css'

async function start() {
    const client = await connect()
    Object.assign(window, {fdunav: {host: client.host}})
    applyTheme(client.ui.theme)
    client.events.on('host:theme.changed', applyTheme)
    const root = createRoot(document.getElementById('root')!)
    flushSync(() => root.render(<App client={client}/>))
}

void start()
