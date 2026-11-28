import type {KeyboardEvent, MouseEvent} from 'react'

type SubmitButton = HTMLButtonElement | HTMLInputElement

const submitSelector = 'button:not([type]), button[type="submit"], input[type="submit"]'
const implicitInputTypes = ['text', 'search', 'password', 'email', 'url', 'tel', 'number']

function submitAction(button: SubmitButton) {
    const form = button.form
    if (!form || button.matches(':disabled')) return
    if (form.noValidate || button.formNoValidate || form.reportValidity()) {
        form.dispatchEvent(new SubmitEvent('submit', {bubbles: true, cancelable: true, submitter: button}))
    }
}

export function activateFormButton(event: MouseEvent) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    const button = event.target.closest<SubmitButton>(submitSelector)
    if (!button?.form) return
    event.preventDefault()
    submitAction(button)
}

export function activateFormWithEnter(event: KeyboardEvent) {
    if (event.defaultPrevented || event.key !== 'Enter' || event.nativeEvent.isComposing ||
        !(event.target instanceof HTMLInputElement) || !implicitInputTypes.includes(event.target.type)) return
    const button = event.target.form?.querySelector<SubmitButton>(submitSelector)
    if (!button) return
    event.preventDefault()
    submitAction(button)
}

export function activateChatWithEnter(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing ||
        !(event.target instanceof HTMLTextAreaElement) || !event.target.form?.matches('.chat-composer')) return
    event.preventDefault()
    event.stopPropagation()
    const button = event.target.form.querySelector<HTMLButtonElement>(submitSelector)
    if (button) submitAction(button)
}
