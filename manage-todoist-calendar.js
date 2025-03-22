function onEventTodoistUpdate(e) {
  var funcName = "onEventTodoistUpdate";
  var propKey = "LAST_RUN_TIMESTAMP_" + funcName;
  var props = PropertiesService.getScriptProperties();
  var lastRun = Number(props.getProperty(propKey)) || 0;
  var now = Date.now();
  
  // If less than 5 seconds have passed since this function last ran, skip processing.
  if (now - lastRun < 5000) {
    Logger.log(funcName + " triggered too soon; skipping execution.");
    return;
  }
  
  // Update the last-run timestamp for this function.
  props.setProperty(propKey, now.toString());
  
  // Call your main function for managing the Todoist calendar.
  manageTodoistCalender();
}

function manageTodoistCalender() {
    var calendarId = '98904512b58a377541bb454d8781f3348fe0f89748b3dcfb661654022c6149bf@group.calendar.google.com';
    var events = getEventsNextSevenDaysAdvanced(calendarId, 7);
    var sorted = sortEventsAdvanced(events);

    Logger.log("Number of Work Events: " + sorted.work.length);
    processEvents(calendarId, sorted.work, colorId=3, guests=["davidsa@monday.com"], guestsToRemove=["dmsalm@gmail.com"] )
    
    Logger.log("Number of Personal Events: " + sorted.personal.length);
    processEvents(calendarId, sorted.personal, colorId=7, guests=["dmsalm@gmail.com"], guestsToRemove=["davidsa@monday.com"])
  
}
  
  /**
   * Retrieves events using the Advanced Calendar Service.
   * @param {string} calendarId - The calendar's ID.
   * @param {number} numberOfDays - How many days ahead to look.
   * @returns {Array<Object>} Array of event objects.
   */
  function getEventsNextSevenDaysAdvanced(calendarId, numberOfDays) {
    var timeZone = "America/New_York";
    
    // Get today's Eastern date as a string (yyyy-MM-dd) and build the midnight string.
    var todayEastern = Utilities.formatDate(new Date(), timeZone, "yyyy-MM-dd");
    var timeMin = todayEastern + "T00:00:00" + Utilities.formatDate(new Date(), timeZone, "XXX");
    
    // Calculate the future date (numberOfDays later) in Eastern time.
    var futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + numberOfDays);
    var futureEastern = Utilities.formatDate(futureDate, timeZone, "yyyy-MM-dd");
    var timeMax = futureEastern + "T00:00:00" + Utilities.formatDate(futureDate, timeZone, "XXX");
    
    var optionalArgs = {
      timeMin: timeMin,
      timeMax: timeMax,
      singleEvents: true,
      orderBy: 'startTime'
    };
    
    var response = Calendar.Events.list(calendarId, optionalArgs);
    var events = response.items || [];
    
    Logger.log("Found " + events.length + " events between " + timeMin + " and " + timeMax);
    return events;
  }
  
  /**
   * Sorts events into work and personal arrays based on start time.
   * In this example, events starting between 8:00 AM (inclusive) and 6:00 PM (exclusive)
   * are considered work events.
   *
   * @param {Array<Object>} events - Array of events from the Advanced Calendar Service.
   * @returns {Object} An object with "work" and "personal" arrays.
   */
  function sortEventsAdvanced(events) {
    var workEvents = [];
    var personalEvents = [];
    
    events.forEach(function(event) {
      var startTime;
      if (event.start && event.start.dateTime) {
        startTime = new Date(event.start.dateTime);
      } else if (event.start && event.start.date) {
        // For all-day events, treat them as starting at midnight.
        startTime = new Date(event.start.date);
      } else {
        return;
      }
      
      var hour = startTime.getHours();
      var day = startTime.getDay(); // 0 = Sunday, 6 = Saturday
      if (hour >= 8 && hour < 18 && day >= 1 && day <= 5) {
        workEvents.push(event);
      } else {
        personalEvents.push(event);
      }
    });
    
    return { work: workEvents, personal: personalEvents };
  }

/**
 * Processes events by patching them with a new color and ensuring a list of desired guests is included.
 * If the event already has the desired color and all the desired guests, it skips patching.
 *
 * @param {string} calendarId - The calendar's ID.
 * @param {Array<Object>} events - Array of events from the Advanced Calendar Service.
 * @param {number|string} colorId - The color to set (e.g., 3 for purple).
 * @param {Array<string>} guests - An array of guest email addresses that must be included.
 */
function processEvents(calendarId, events, colorId, guests, guestsToRemove) {
    events = events || [];
    colorId = colorId || null;
    guests = guests || [];
    guestsToRemove = guestsToRemove || [];
    var patchCount = 0;
    events.forEach(function(event) {
      if (patchCount >= 55) {
        Logger.log("Reached patch limit of 55. Stopping further patches.");
        return;
      }
      // For recurring events, strip any suffix after an underscore.
      //var eventId = event.id.indexOf('_') !== -1 ? event.id.split('_')[0] : event.id;
      var eventId = event.id;
      
      // Get the current event color (as a string) and current attendees emails.
      var currentColor = event.colorId ? String(event.colorId) : null;
      var currentAttendees = [];
      if (event.attendees) {
        currentAttendees = event.attendees.map(function(att) { return att.email; });
      }
      
      // Check if the event already has the desired color,
      // all desired guests, and none of the undesired guests.
      var hasDesiredGuests = guests.every(function(guest) {
        return currentAttendees.indexOf(guest) !== -1;
      });
      var hasNoUndesiredGuests = guestsToRemove.every(function(guest) {
        return currentAttendees.indexOf(guest) === -1;
      });
      
      if (currentColor === String(colorId) && hasDesiredGuests && hasNoUndesiredGuests) {
        Logger.log("Skipping event " + eventId + " since it already has colorId: " + colorId +
                   ", desired guests, and no undesired guests.");
        return; // Skip patching this event.
      }
      
      // Build new attendees list: start with current attendees, excluding any guests to remove.
      var newAttendeesEmails = currentAttendees.filter(function(email) {
        return guestsToRemove.indexOf(email) === -1;
      });
      // Add desired guests if missing.
      guests.forEach(function(guest) {
        if (newAttendeesEmails.indexOf(guest) === -1) {
          newAttendeesEmails.push(guest);
        }
      });
      // Convert emails to required object format.
      var newAttendees = newAttendeesEmails.map(function(email) {
        return { email: email };
      });
      
      // Prepare payload with the new color and attendees list.
      var payload = { colorId: String(colorId), attendees: newAttendees, guestsCanModify: true };
      
      try {
        var patchedEvent = Calendar.Events.patch(payload, calendarId, eventId);
        patchCount++;
        Logger.log("Successfully patched event: " + patchedEvent.id);
      } catch (err) {
        Logger.log("Error patching event " + eventId + ": " + err.toString());
      }
      });
  }