# User journeys

Steps marked **test** run automatically in `tests/e2e`.

## 1. First time

1. The landing page asks nothing. The example purchase can be moved through time: ordered, delivered, return due, refund. **test**
2. Sign up with email and password. A name is optional. **test**
3. Step one: country (decides the assumed return rules), currency, optional budget.
4. Step two: add an order, upload an invoice or look around with sample data. **test**
5. The first own order shows its lifeline and the return date. This is the moment the product explains itself.

**Risk:** step 5 needs a delivered order. If the parcel is still on its way, the page says that the clock starts on delivery.
**Can fail:** the email address already has an account. The form says so and keeps what was typed. **test** for a failed login.

## 2. Adding a purchase

1. "Add order" is on every page, on the phone in the middle of the bottom bar. **test**
2. Shop with suggestions, date, status, products. The total fills itself in and can be overwritten. **test**
3. Mistakes are shown at the field, and the first one gets the focus. **test**
4. After saving: the order with its return date. **test**

**Other way in:** upload an invoice, let it be read, compare, save. The original stays next to the form. Without AI the form is empty and the document is already connected.
**Can fail:** no connection. Nothing is lost, and the message says that nothing was changed.

## 3. Returning something

1. The overview shows "Return window ends in 3 days".
2. On the order: "Return something". Choose products and quantity, check the amount. **test**
3. "I sent it back" with date and parcel number. **test**
4. After more than two weeks without money, a notice appears. "Write to the shop" opens a finished message. **test** for the message
5. "Money arrived" with the real amount, also when a fee was kept. Spending goes down. **test**

**Can fail:** the shop refuses. "Shop rejected it" keeps the history and can be reopened. A return cannot skip steps, and no more can go back than was bought. **test**

## 4. Asking

1. "Ask OWNLY" shows examples with real topics.
2. A question in German or English. **test**
3. A short answer with links to the records it used. **test**
4. A question outside the records gets an honest answer and a list of what can be asked.

**With AI:** freer questions, after consent. **Without:** fixed questions on the same data. The page says which one is active.
**Can fail:** too many questions in an hour, provider not reachable, answer cut off. Each has its own message.

## 5. Budget

1. Set one amount for every month, during the start or later.
2. Overview and Spending show used and left, after refunds. **test**
3. Add a period with a name, from and until, across months if needed. **test**
4. While the period runs, it is the one that counts. The shortest matching period wins.
5. An unusual month or category appears as an observation, only when there are three full months to compare with.

**Can fail:** the end is before the start. The form says so. **test**
