import { Box, ChartNoAxesCombined, FileText, FolderKanban, Gavel, House, ListChecks, Search } from 'lucide-react'
import { OrbitMark } from '@/components/ui/orbit'
import type { Tour } from '../types'
import { chatStep, helpStep, page, tapPage } from './shared'

/** Executive: decisions, every project in a line, insights, the weekly report */
export const executiveTour: Tour = {
  title: 'All projects in Orbit',
  minutes: 4,
  intro: (c) => {
    const n = c.db.projects.length
    return `Hi ${c.user.name.split(' ')[0]}. Orbit keeps all ${n} projects in one place. Site teams update it as they work, so nothing waits for a report. This shows where to decide, where to look, and how to go from a number to the work behind it.`
  },
  flow: [
    {
      when: 'Every morning',
      nodes: [
        { icon: House, title: 'Read Home', sub: 'Summary of all projects', go: ['home'] },
        { icon: Gavel, title: 'Decide', sub: 'Approvals sent to you', tone: 'warn', go: ['home', 'exec-decide'] },
        { icon: FolderKanban, title: 'Projects in one line', sub: 'Late, may be late, stopped', go: ['home', 'exec-projects'] },
      ],
    },
    {
      when: 'Go deeper',
      nodes: [
        { icon: Box, title: 'Project page', sub: 'Site model and money', go: ['project'] },
        { icon: ChartNoAxesCombined, title: 'Insights', sub: 'Numbers with the cause', go: ['insights'] },
      ],
    },
    {
      when: 'Every week',
      loose: true,
      nodes: [
        { icon: FileText, title: 'Weekly report', sub: 'All projects', go: ['report'] },
        { icon: ListChecks, title: 'Work', sub: 'Everything in one list', go: ['work'] },
        { icon: Search, title: 'Ask Orbit', sub: 'Ask in plain words', go: ['work', 'search'] },
      ],
    },
  ],
  chapters: [
    {
      key: 'home',
      title: 'Home',
      icon: House,
      match: (p) => p.startsWith('/home'),
      steps: [
        { target: 'nav-home', route: () => '/home', side: 'right', title: 'Home = all projects today', body: 'Open Home every morning. What needs you, then every project.' },
        {
          target: 'exec-summary', route: () => '/home', title: 'Morning summary',
          body: 'Orbit reads all projects and writes what matters. Tap a blue word to open the items behind it.',
          was: 'Calls and reports from each PM',
        },
        { target: 'exec-decide', route: () => '/home', title: 'You need to decide', body: 'Approvals and problems sent to you. Biggest and most urgent first.' },
        { target: 'drawer', route: () => '/home', scene: 'decision', side: 'left', optional: true, title: 'Open one', body: 'Amount, who asked, the checks done and the history. Approve or send back from here.' },
        { target: 'agenda-approve', route: () => '/home', optional: true, title: 'Quick approve', body: 'When every check is done, approve from the list. Tap twice to be sure.' },
        { target: 'exec-projects', route: () => '/home', title: 'Every project in one line', body: 'Percent done, likely finish and the first stopped job. Tap a project to open it.' },
        { target: 'exec-insights', route: () => '/home', optional: true, title: 'Things to check', body: 'Orbit finds patterns in your items. Each one opens the items behind it.' },
      ],
    },
    {
      key: 'project',
      title: 'Project page',
      icon: Box,
      match: (p) => /^\/projects\/[^/]+$/.test(p),
      steps: [
        { target: 'project-model', route: page(''), title: 'Site model', body: 'Every villa in 3D, coloured by stage. Tap a villa to open it.' },
        { target: 'project-money', route: page(''), optional: true, title: 'Money', body: 'Budget, spent, given in orders and likely cost.' },
        { target: 'scope', route: page(''), title: 'One project or all', body: 'Switch between projects here. Home, Work and Insights follow what you pick.' },
      ],
    },
    {
      key: 'insights',
      title: 'Insights',
      icon: ChartNoAxesCombined,
      match: (p) => p.startsWith('/insights'),
      steps: [
        tapPage('insights', 'Insights', '/insights', 'Tap Insights.'),
        { target: 'insights-tabs', route: () => '/insights', title: 'Overview and people', body: 'Overview is the projects. People is work recorded by each person.' },
        { target: 'insights-body', route: () => '/insights', side: 'left', title: 'Every number opens its items', body: 'Tap a number to see the items behind it. Counts show recorded work, not how good someone is.' },
      ],
    },
    {
      key: 'report',
      title: 'Weekly report',
      icon: FileText,
      match: () => false,
      steps: [
        { target: 'weekly-report', route: () => '/home', title: 'Weekly report', body: 'Tap Weekly report.' },
        {
          target: 'sheet', route: () => '/home', scene: 'exec-report', side: 'left', title: 'Report for all projects',
          body: 'Summary, key numbers and what changed since last week, for every project. Share it or save as PDF.',
          was: 'Reports collected from each PM',
        },
      ],
    },
    {
      key: 'work',
      title: 'Work and Ask Orbit',
      icon: ListChecks,
      match: (p) => p.startsWith('/work') || p.startsWith('/chat') || p.startsWith('/ask'),
      steps: [
        tapPage('work', 'Work', '/work', 'Tap Work. Every item given to you, on every project.'),
        { target: 'work-tabs', route: () => '/work', title: 'Mine and waiting on others', body: 'Mine: you must act. Waiting on others: you gave it. Done: finished.' },
        { target: 'work-filter', route: () => '/work', title: 'Filter', body: 'Show only approvals, problems, orders or questions.' },
        {
          target: 'search', title: 'Search or ask Orbit',
          body: <span className="flex items-start gap-1.5"><OrbitMark size={15} className="mt-0.5 shrink-0 text-ai" />Find any item. Or ask in plain words, like “which orders are late?”. Orbit shows where its answer came from.</span>,
        },
        chatStep,
        helpStep,
      ],
    },
  ],
  takeaways: [
    'Open Home first. Decide what is sent to you.',
    'Every project is one line. Tap it to go deeper.',
    'Every number opens the items behind it.',
    'Share the weekly report. No need to collect reports.',
    'Ask Orbit anything in plain words.',
  ],
}
