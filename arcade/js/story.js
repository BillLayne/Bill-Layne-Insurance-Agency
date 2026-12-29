// STORM SHIELD: CAROLINA - story, barks, coverage facts. Pure data.
// who ids: 'dottie' (dispatcher), 'runner' (player), 'lapse' (villain), 'neighbor', 'golem', 'hitrun'.
// Coverage icons are single SVG path strings in a 0 0 64 64 box (evenodd fill),
// so they work both in <path d> and in canvas with new Path2D(d).

const D = 'dottie', R = 'runner', B = 'lapse', N = 'neighbor';

export const STORY = {
  title: 'Storm Shield: Carolina',
  tagline: 'Your Neighbor. Your Agent.',
  villain: 'Baron Lapse',

  cast: {
    dottie:   { name: 'Dottie', role: 'Dispatch', color: '#ffd966' },
    runner:   { name: 'The Runner', role: 'You', color: '#7fc4ff' },
    lapse:    { name: 'Baron Lapse', role: 'Bad weather', color: '#ff5f7a' },
    neighbor: { name: 'Neighbor', role: 'Thankful', color: '#6fe39a' },
    golem:    { name: 'Hail Golem', role: 'Mostly ice', color: '#a9e8ff' },
    hitrun:   { name: 'The Hit-and-Run', role: 'Uninsured', color: '#ff8b4a' }
  },

  stages: [
    {
      id: 'elkin', name: 'Bridge Street Rush', place: 'Elkin', time: 'Sunset',
      intro: [
        { who: D, line: 'Dispatch to Runner! Baron Lapse just blew into Elkin.' },
        { who: B, line: 'A lapsed policy! My favorite. I shall have it with gravy.' },
        { who: D, line: 'Not on my shift. Grab coverages, blast hazards, wave at folks.' },
        { who: R, line: 'Shield Runner rolling. Save me a biscuit.' }
      ],
      bossName: 'Hail Golem',
      bossIntro: [
        { who: 'golem', line: 'GOLEM. DENT. EVERY. HOOD.' },
        { who: D, line: 'Hail is a comprehensive claim, hon. Get that blue shield up!' }
      ],
      outro: [
        { who: D, line: 'He melted! Bridge Street smells like a wet snow cone.' },
        { who: N, line: 'My tomatoes made it! Come back for a sandwich.' },
        { who: B, line: 'Enjoy your sandwich. It gets dark in the valley.' }
      ]
    },
    {
      id: 'valley', name: 'Yadkin Valley Night Run', place: 'Yadkin Valley', time: 'Midnight',
      intro: [
        { who: D, line: 'Vineyard roads tonight. Rain, deer, and folks with no insurance.' },
        { who: R, line: 'In that order?' },
        { who: D, line: 'All at once, sugar. Headlights on.' }
      ],
      bossName: 'The Hit-and-Run',
      bossIntro: [
        { who: 'hitrun', line: 'Insurance? Never heard of her!' },
        { who: D, line: 'Uninsured, and proud of it. UM/UIM is the shield you want.' }
      ],
      outro: [
        { who: 'hitrun', line: 'Okay, okay! Who do I call about getting a policy?' },
        { who: D, line: 'Pull over nicely, dear, and we will talk.' },
        { who: B, line: 'Fine. I will handle this myself. Meet me on the mountain!' }
      ]
    },
    {
      id: 'ridge', name: 'Blue Ridge Showdown', place: 'Pilot Mountain', time: 'Storm front',
      intro: [
        { who: D, line: 'That is not a cloud on Pilot Mountain. That is a hat.' },
        { who: B, line: 'Every missed renewal made me stronger! Behold my weather!' },
        { who: R, line: 'Behold my truck.' },
        { who: D, line: 'The whole county is listening, Runner. Bring it home.' }
      ],
      bossName: 'Baron Lapse',
      bossIntro: [
        { who: B, line: 'I am the gap between policies! I am the unopened envelope!' },
        { who: R, line: 'You are wind in a hat.' },
        { who: D, line: 'Hit him when he winds up!' }
      ],
      outro: [
        { who: B, line: 'Reinstated? All of them? Nooo! My beautiful gaps!' },
        { who: D, line: 'Blue skies from Dobson to Elkin. Would you look at that.' }
      ]
    }
  ],

  // Facts checked against NC Department of Insurance consumer pages (see NOTES-story.md).
  coverages: {
    collision: {
      name: 'Collision', short: 'Crash shield', color: '#ff7f3f',
      effect: 'Absorbs crashes with vehicles and objects',
      fact: 'Helps repair your car after a crash with a vehicle or object, or a rollover.',
      icon: 'M32 2l6 11 11-6-1 12 13 1-7 9H10l-7-9 13-1-1-12 11 6zM17 32h30l5 10c3 1 5 3 5 6v9h-8v-5H15v5H7v-9c0-3 2-5 5-6zm3 4l-3 7h30l-3-7zm-4 10a3 3 0 1 0 .1 0zm32 0a3 3 0 1 0 .1 0z'
    },
    comprehensive: {
      name: 'Comprehensive', short: 'Weather and wildlife', color: '#4fd2ff',
      effect: 'Blocks hail, deer, falling trees, debris and lightning',
      fact: 'Also called other than collision: hail, wind, fire, theft, animals, falling trees.',
      icon: 'M18 38C9 38 4 32 4 25s6-12 12-12C19 6 25 3 32 3c9 0 16 6 17 14 7 0 11 5 11 11 0 6-5 10-11 10zM15 44a5 5 0 1 0 .1 0zm17 5a6 6 0 1 0 .1 0zm17-5a5 5 0 1 0 .1 0z'
    },
    umuim: {
      name: 'UM/UIM', short: 'Uninsured driver shield', color: '#b58cff',
      effect: 'Blocks the uninsured rival in this game',
      fact: 'Helps with injuries when an at-fault driver has no insurance, or not enough.',
      icon: 'M32 2l25 8v20c0 16-11 26-25 32C18 56 7 46 7 30V10zm0 10a8 8 0 1 0 .1 0zM17 43h30c0-9-6-14-15-14s-15 5-15 14z'
    },
    liability: {
      name: 'Liability', short: 'Protects others', color: '#ffd23f',
      effect: 'Triple shot that never harms a neighbor',
      fact: 'Helps pay for injuries or damage you cause to other people.',
      icon: 'M21 8a9 9 0 1 0 .1 0zM43 8a9 9 0 1 0 .1 0zM3 55V44c0-10 7-15 17-15 5 0 9 1 12 4 3-3 7-4 12-4 10 0 17 5 17 15v11H36V44h-8v11z'
    },
    roadside: {
      name: 'Roadside', short: 'Quick repair', color: '#4fe08a',
      effect: 'Patches up your truck on the spot',
      fact: 'Can help with a tow, a jump start or a flat tire.',
      icon: 'M44 3c-9 0-16 7-16 16 0 2 0 4 1 6L5 49c-3 3-3 7 0 10s7 3 10 0l24-24c2 1 4 1 6 1 9 0 16-7 16-16 0-3-1-5-2-7L48 24l-8-8L51 5c-2-1-5-2-7-2zM11 50a3 3 0 1 0 .1 0z'
    },
    rental: {
      name: 'Rental', short: 'Second set of wheels', color: '#ff86c3',
      effect: 'One extra truck if yours is wrecked',
      fact: 'Helps pay for a rental while your car is repaired after a covered loss.',
      icon: 'M20 12a18 18 0 1 0 17 25h5l5-5 5 5 9-9-6-6H37A18 18 0 0 0 20 12zm-3 12a6 6 0 1 1-.1 0z'
    }
  },

  barks: {
    nearMiss: ['Close enough to read the bumper sticker!', 'Threaded it like a biscuit needle!', 'Paint still on? Paint still on.', 'Whew! That one had opinions.', 'Slicker than a greased skillet!', 'You could have shared a mirror!', 'Bless that gap.'],
    combo: ['Hot streak!', 'You are cooking with cast iron!', 'Now that is neighborly driving!', 'Keep it rolling, Runner!', 'The whole office is cheering!', 'Somebody ring the porch bell!', 'Smooth as sweet tea!'],
    // Hit without the matching shield: names the coverage that would apply.
    hit: {
      hail: ['Hail! That is a comprehensive claim.', 'Ouch. Hail falls under comprehensive.', 'Dented! Comprehensive is the one for hail.', 'Ice to the hood. Think comprehensive.', 'Hailstones count as comprehensive.', 'Grab the blue one! Hail is comprehensive.'],
      deer: ['Deer strike? That is comprehensive, not collision.', 'He is fine! Deer hits go under comprehensive.', 'Oh dear. Comprehensive handles animals.', 'Surprise! Deer fall under comprehensive.', 'He bounded off. Comprehensive covers deer hits.', 'Animals mean comprehensive, hon.'],
      reckless: ['No insurance on that one! Think UM/UIM.', 'Uninsured driver! UM/UIM is made for this.', 'He hit you and has no policy. UM/UIM time.', 'Driver at fault uninsured? UM may help.', 'Look for the purple shield: UM/UIM.', 'Some folks drive uninsured. UM/UIM helps.'],
      tree: ['Tree falling on you? Think comprehensive.', 'Timber! Falling tree! Comprehensive!', 'That oak had plans. Comprehensive!', 'Falling tree! Blue comprehensive shield!', 'Falling trees go under comprehensive.', 'Falling branches? Think comprehensive.'],
      car: ['Fender bender! That is collision.', 'Crunch. Collision is the one for that.', 'Hit a vehicle? Collision coverage.', 'Trading paint is a collision claim.', 'Orange shield next time: collision.', 'Car meets car. Think collision.'],
      debris: ['Was that a trampoline? Comprehensive!', 'Flying junk! Falling objects are comprehensive.', 'Somebody lost a roof. Think comprehensive.', 'Wind-tossed debris: comprehensive.', 'That trash can had wings! Comprehensive.', 'Storm debris? Grab the blue shield.'],
      gremlin: ['Storm imp! Treat him like weather: comprehensive.', 'He is part of the storm. Blue shield, Runner!', 'Swat that imp! Grab comprehensive!', 'Little pest! Line up and shoot him first.'],
      lightning: ['Zapped! Lightning is comprehensive.', 'That was a bolt! Think comprehensive.', 'Lightning goes under comprehensive.', 'Hair standing up? Comprehensive, hon.', 'Sky got you. Comprehensive is the shield.', 'Watch the rings! Lightning is comprehensive.']
    },
    // Hit absorbed by the matching shield, by coverage key.
    block: {
      collision: ['Collision coverage took that one!', 'Crash absorbed. That is collision at work.', 'Bump! Collision has it.', 'Orange shield, zero dents.', 'Collision: for crashes and rollovers.', 'Not a scratch. Thanks, collision!'],
      comprehensive: ['Comprehensive caught it!', 'Weather, meet comprehensive.', 'Bounced right off the blue shield!', 'Hail, deer, falling trees: comprehensive.', 'Comprehensive has the sky covered.', 'Not today, storm!'],
      umuim: ['UM/UIM had your back!', 'No policy on him, but UM/UIM on you.', 'Uninsured driver, covered Runner.', 'Purple shield for the win!', 'Too little insurance? Think UIM.', 'His mistake, your shield.']
    },
    pickup: {
      collision: ['Collision is up! Crashes bounce off.'], comprehensive: ['Comprehensive is up! Bring on the weather.'],
      umuim: ['UM/UIM is up! Watch for smokers.'], liability: ['Liability on! It protects other folks.'],
      roadside: ['Roadside patched you right up!'], rental: ['Rental ready. You have a spare ride!']
    },
    rescue: ['Thank you, Shield Runner!', 'You saved my porch swing!', 'Come by for supper!', 'I told Earl you would come!', 'My gnomes are safe!', 'You all are good neighbors!', 'Honk if you like pie!'],
    lowHealth: ['She is smoking, Runner! Find a green wrench!', 'Roadside! Now would be good!', 'That truck is held together by hope!', 'Easy, hon. One more could do it.', 'I can hear that rattle from here!', 'Look for the green one, quick!'],
    bossHit: ['Right in the weather!', 'He felt that one!', 'Pour it on, Runner!', 'That knocked the wind out of him!', 'Again! Do that again!', 'He is wobbling!', 'Somebody is getting nervous!'],
    claimReady: ['Claim meter full! Let it rip!', 'File that claim, Runner!', 'Claim Blast is ready, hon!', 'Meter is full. Push the big gold button!', 'Clear the road with a Claim Blast!', 'Paperwork is done. Blast away!'],
    extraLife: ['Totaled! Good thing you had rental.', 'Rental truck rolling up. Back at it!', 'New wheels! Rental saves the day.'],
    lapse: ['Miss a payment! Miss it for me!', 'I smell an expired policy!', 'Your little truck is adorable!', 'Tick tock goes the renewal date!', 'Your forecast is me!', 'Curses! You people read your mail!']
  },

  tips: [
    'Hit a deer? That is usually comprehensive, not collision.',
    'Hail damage falls under comprehensive, also called other than collision.',
    'Collision is for crashes with a vehicle or object, and rollovers.',
    'Liability helps pay for harm you cause to others. It does not fix your car.',
    'UM/UIM helps when the driver who hurt you has no insurance, or too little.',
    'Rental and roadside are usually optional. Ask whether you have them.',
    'Swerved for a deer and hit a tree? That is usually collision.',
    'NC-registered vehicles need liability insurance.',
    'Near misses build your combo. So does good timing.',
    'Moved, married, or bought a car? Tell your agent.',
    'Drive through a neighbor\'s ring to rescue them.',
    'Save your Claim Blast for a crowded road.'
  ],

  ranks: [
    { min: 0, name: 'Porch Sitter' },
    { min: 9000, name: 'Road Rookie' },
    { min: 22000, name: 'Good Neighbor' },
    { min: 60000, name: 'Storm Chaser' },
    { min: 105000, name: 'Shield Runner' },
    { min: 150000, name: 'Legend of Bridge Street' }
  ],

  ending: [
    { who: B, line: 'I am just... a light breeze now. Pleasant, even. Disgusting.' },
    { who: N, line: 'Three cheers for the Shield Runner!' },
    { who: D, line: 'Nice driving. Park it out back. Your biscuit is still warm.' },
    { who: R, line: 'Any more storms out there?' },
    { who: D, line: 'Always, hon. That is why we answer the phone.' }
  ],

  report: {
    title: 'Coverage Report',
    heads: { gameover: 'Road closed', stageclear: 'Stage clear', ending: 'Carolina saved' },
    subs: { gameover: 'The Baron got this round. The truck is already in the shop.', stageclear: 'The road is open and the porch lights are on.', ending: 'Blue skies from the Yadkin Valley to Pilot Mountain.' },
    // {b} = label for blocked/used count, {e} = label for hits taken without it
    rows: {
      collision:     { b: 'blocked', e: 'got through', line: 'For crashes with a vehicle or object, or a rollover.' },
      comprehensive: { b: 'blocked', e: 'got through', line: 'For hail, deer, falling trees, wind, fire and theft.' },
      umuim:         { b: 'blocked', e: 'got through', line: 'May help with your injuries if the driver at fault has no insurance or too little.' },
      liability:     { b: 'used', e: 'missed', line: 'For injuries or damage you cause to other people.' },
      roadside:      { b: 'used', e: 'missed', line: 'For a tow, a jump start or a flat tire.' },
      rental:        { b: 'used', e: 'missed', line: 'For a rental during repairs after a covered loss.' }
    },
    clean: 'No hits, no claims. Dottie is framing this one.',
    hedge: 'Game shields are fictional. Real coverage depends on your policy, limits and any applicable deductible.',
    disclaimer: 'Just for fun. Not a policy, quote or advice.',
    ctaLead: 'Wondering what your own policy would do?',
    cta: 'Call or text our team',
    call: { label: '336-835-1993', href: 'tel:+13368351993' },
    text: { label: '336-827-9065', href: 'sms:+13368279065' },
    web: { label: 'www.BillLayneInsurance.com', href: 'https://www.BillLayneInsurance.com' },
    address: '1283 N Bridge St, Elkin NC 28621'
  }
};
export default STORY;
