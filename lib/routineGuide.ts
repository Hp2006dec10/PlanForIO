export const routineExamples = [
  {
    name: 'Gym',
    goal: 'Once a day, six days a week.',
    setup: 'Repeat every 1 week → select Monday–Saturday → All day → Ends: Never → Mark missed.',
    usage: 'Complete each visit. If you skip Monday, it is missed; Tuesday stays on the schedule. An unfinished day also becomes missed after that day ends.',
  },
  {
    name: 'Driving school',
    goal: 'Ten lessons in total, at most one a day.',
    setup: 'Repeat every 1 day → All day → Ends: After completions → Total completions: 10 → Postpone.',
    usage: 'Complete each lesson to advance the count. Postpone to tomorrow moves the outstanding lesson without using up a completion. The routine ends after ten completed lessons.',
  },
  {
    name: 'Drink water or take medication',
    goal: 'Several separate occurrences each day.',
    setup: 'Repeat every 1 day → turn off All day → Add time for each occurrence, such as 08:00, 12:00, and 18:00 → Ends: Never → Mark missed.',
    usage: 'Complete each occurrence separately. Completing the morning one leaves the others pending. Skipping one marks only that occurrence missed; tomorrow starts fresh.',
  },
  {
    name: 'Water plants',
    goal: 'Every three days, with flexible dates.',
    setup: 'Repeat every 3 days → All day → Ends: Never → Postpone.',
    usage: 'If watering is due Monday and you complete it Wednesday, the next watering is Saturday. Postpone moves the outstanding watering to tomorrow. Only one occurrence stays outstanding.',
  },
  {
    name: 'Pay rent',
    goal: 'Due on the first of every month until paid.',
    setup: 'Choose a start date on the 1st → Repeat every 1 month → All day → Ends: Never → Keep overdue.',
    usage: 'An unpaid month stays overdue until you complete it. Paying late does not move next month’s due date. For dates such as the 31st, shorter months use their last day.',
  },
  {
    name: 'Practice guitar',
    goal: 'On selected weekdays until an exam.',
    setup: 'Repeat every 1 week → select your practice days → Ends: On a date → choose the exam date → Mark missed.',
    usage: 'Complete each practice session. Skipped sessions are missed, later sessions keep their dates, and nothing new is scheduled after the end date.',
  },
];
