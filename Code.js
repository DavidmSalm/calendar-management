// Main function to process events
function autoInviteForBusinessHours() {
  var calendarId = '98904512b58a377541bb454d8781f3348fe0f89748b3dcfb661654022c6149bf@group.calendar.google.com';
  var calendar = getCalendarById(calendarId);
  if (!calendar) {
    Logger.log("Calendar not found for ID: " + calendarId);
    return;
  }
  
  var current = new Date();
  var timeWindow = calculateTimeWindow(current);
  Logger.log("Fetching events from " + timeWindow.start + " to " + timeWindow.end);
  
  var events = calendar.getEvents(timeWindow.start, timeWindow.end);
  
  // Business hours parameters
  var weekdays = [1, 2, 3, 4, 5];
  var startHour = 8; // 8 AM
  var endHour = 20;  // 8 PM
  
  // Forbidden words and guest configuration
  var forbiddenWords = ['cancelled', 'private', 'do not invite', 'readwise'];
  var defaultGuest = "davidsa@monday.com";
  var backupGuest = "dmsalm@gmail.com";
  
  events.forEach(function(event) {
    // If event is within business hours, process default guest addition/removal.
    if (isWithinBusinessHours(event, weekdays, startHour, endHour)) {
      processEvent(event, forbiddenWords, [defaultGuest]);
    }
    // For all events, if the default guest is missing, add the backup guest.
    addBackupGuestIfDefaultMissing(event, defaultGuest, backupGuest);
  });
}

// Retrieves the calendar object by ID
function getCalendarById(calendarId) {
  return CalendarApp.getCalendarById(calendarId);
}

// Calculates the time window: start from previous 3 AM until 7 days later
function calculateTimeWindow(current) {
  var start = new Date(current);
  start.setHours(3, 0, 0, 0);
  if (current < start) {
    start.setDate(start.getDate() - 1);
  }
  var end = new Date(current.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start: start, end: end };
}

// Checks if an event occurs within defined business hours
function isWithinBusinessHours(event, weekdays, startHour, endHour) {
  var eventStart = event.getStartTime();
  var eventDay = eventStart.getDay(); // 0 = Sunday, 6 = Saturday
  var eventHour = eventStart.getHours();
  return (weekdays.indexOf(eventDay) !== -1 && eventHour >= startHour && eventHour < endHour);
}

// Determines if an event title contains any forbidden words
function eventContainsForbiddenWords(event, forbiddenWords) {
  var title = event.getTitle().toLowerCase();
  return forbiddenWords.some(function(word) {
    return title.indexOf(word) !== -1;
  });
}

// Retrieves a list of guest emails from an event
function getEventGuestEmails(event) {
  return event.getGuestList().map(function(guest) {
    return guest.getEmail();
  });
}

// Adds default guests if they are not already invited
function addDefaultGuests(event, defaultGuests) {
  var currentGuests = getEventGuestEmails(event);
  defaultGuests.forEach(function(email) {
    if (currentGuests.indexOf(email) === -1) {
      event.addGuest(email);
    }
  });
}

// Removes default guests if present
function removeDefaultGuests(event, defaultGuests) {
  var currentGuests = getEventGuestEmails(event);
  defaultGuests.forEach(function(email) {
    if (currentGuests.indexOf(email) !== -1) {
      event.removeGuest(email);
    }
  });
}

// Processes an event based on forbidden words: adds or removes default guests accordingly
function processEvent(event, forbiddenWords, defaultGuests) {
  if (eventContainsForbiddenWords(event, forbiddenWords)) {
    removeDefaultGuests(event, defaultGuests);
  } else {
    addDefaultGuests(event, defaultGuests);
    event.setGuestsCanModify(true);
  }
}

// If the default guest is missing, add the backup guest
function addBackupGuestIfDefaultMissing(event, defaultGuest, backupGuest) {
  var currentGuests = getEventGuestEmails(event);
  if (currentGuests.indexOf(defaultGuest) === -1 && currentGuests.indexOf(backupGuest) === -1) {
    event.addGuest(backupGuest);
    event.setGuestsCanModify(true);
  }
}

// Trigger setup: creates a trigger for event updates on the specified calendar
function triggerOnEventCreation() {
  ScriptApp.newTrigger('autoInviteForBusinessHours')
    .forUserCalendar('98904512b58a377541bb454d8781f3348fe0f89748b3dcfb661654022c6149bf@group.calendar.google.com')
    .onEventUpdated()
    .create();
}