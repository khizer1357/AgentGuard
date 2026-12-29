import type { BrowserStep } from './api'

export interface BrowserTemplate {
  id: string
  name: string
  description: string
  url: string
  steps: BrowserStep[]
}

export const browserTemplates: BrowserTemplate[] = [
  {
    id: 'custom',
    name: 'Custom Test',
    description:
      'Build your own browser automation workflow from scratch.',
    url: '',
    steps: [
      {
        action: 'click',
        selector: ''
      }
    ]
  },

  {
    id: 'page-content',
    name: 'Verify Page Content',
    description:
      'Verify that expected text is visible on a webpage.',
    url: '',
    steps: [
      {
        action: 'check_text',
        value: 'Welcome'
      }
    ]
  },

  {
    id: 'search',
    name: 'Search Functionality',
    description:
      'Enter a search query and verify the expected results.',
    url: '',
    steps: [
      {
        action: 'fill',
        selector: 'input[type="search"]',
        value: 'Laptop'
      },
      {
        action: 'press',
        selector: 'input[type="search"]',
        value: 'Enter'
      },
      {
        action: 'check_text',
        value: 'Search results'
      }
    ]
  },

  {
    id: 'form-submission',
    name: 'Form Submission',
    description:
      'Complete a form and verify its confirmation message.',
    url: '',
    steps: [
      {
        action: 'fill',
        selector: 'input[name="name"]',
        value: 'Test User'
      },
      {
        action: 'fill',
        selector: 'input[name="email"]',
        value: 'test@example.com'
      },
      {
        action: 'click',
        selector: 'button[type="submit"]'
      },
      {
        action: 'check_text',
        value: 'Thank you'
      }
    ]
  },

  {
    id: 'button-interaction',
    name: 'Button Interaction',
    description:
      'Click a button and verify the resulting page content.',
    url: '',
    steps: [
      {
        action: 'click',
        selector: '#submit-button'
      },
      {
        action: 'check_text',
        value: 'Success'
      }
    ]
  },

  {
    id: 'todo-demo',
    name: 'Todo Demo',
    description:
      'Create a task and verify that it appears in the todo list.',
    url: 'https://demo.playwright.dev/todomvc/',
    steps: [
      {
        action: 'fill',
        selector: 'input.new-todo',
        value: 'AgentGuard Test'
      },
      {
        action: 'press',
        selector: 'input.new-todo',
        value: 'Enter'
      },
      {
        action: 'check_text',
        value: 'AgentGuard Test'
      }
    ]
  }
]