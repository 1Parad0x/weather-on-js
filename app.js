const labels = {
    en: {
        title: 'City weather', city: 'City', search: 'Search', day: 'Forecast',
        fields: ['Low', 'High', 'Wind', 'Humidity', 'Sunrise', 'Sunset'],
        speed: 'km/h', choose: 'Choose a location', empty: 'Enter a city name.',
        loading: 'Looking up the weather…', none: 'No matches. Try another spelling.',
        limit: 'Too many requests. Try again later.', timeout: 'Request timed out. Try again.',
        offline: 'Check your connection and try again.', service: 'Service unavailable. Try again later.',
        invalid: 'Unexpected response. Try again.'
    },
    ru: {
        title: 'Погода в городе', city: 'Город', search: 'Найти', day: 'Прогноз',
        fields: ['Минимум', 'Максимум', 'Ветер', 'Влажность', 'Восход', 'Закат'],
        speed: 'км/ч', choose: 'Выберите город', empty: 'Введите название города.',
        loading: 'Загружаем данные…', none: 'Город не найден. Проверьте название.',
        limit: 'Слишком много запросов. Повторите позже.', timeout: 'Время ожидания истекло. Повторите поиск.',
        offline: 'Проверьте соединение и повторите поиск.', service: 'Сервис недоступен. Повторите позже.',
        invalid: 'Ошибка в данных. Повторите поиск.'
    }
}

const $ = selector => document.querySelector(selector)
const run = latestOnly()
let lang = 'en'
let message = ''
let result

function render() {
    const words = labels[lang]
    document.documentElement.lang = lang
    document.title = words.title
    for (const id of ['en', 'ru']) $('#' + id).setAttribute('aria-pressed', id === lang)
    document.querySelectorAll('[data-label]').forEach(node => {
        node.textContent = words[node.dataset.label]
    })
    $('[role=status]').textContent = message ? words[message] : ''
    $('section').hidden = !result
    if (!result) return
    const { name, data } = result
    const degrees = value => Math.round(value) + '°'
    $('h2').textContent = name
    $('#observed').textContent = [localDate(data.observed, lang), data.time, data.timezone].join(' · ')
    $('img').src = data.icon === 'moon' ? 'icons/moon.svg' : 'icons/' + data.icon + '.png'
    $('#degrees').textContent = degrees(data.temperature) + 'C'
    $('#condition').textContent = data.condition[lang]
    $('#day').textContent = words.day + ' · ' + localDate(data.day, lang)
    $('dl').replaceChildren()
    const values = [degrees(data.min), degrees(data.max), data.wind + ' ' + words.speed,
        data.humidity + '%', data.sunrise, data.sunset]
    values.forEach((value, i) => {
        const row = document.createElement('div')
        const term = document.createElement('dt')
        const detail = document.createElement('dd')
        term.textContent = words.fields[i]
        detail.textContent = value
        row.append(term, detail)
        $('dl').append(row)
    })
}

function statusMessage(key) {
    result = null
    $('#options').replaceChildren()
    message = Object.hasOwn(labels.en, key) ? key : 'invalid'
    render()
}

function placeName(place) {
    return [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(', ')
}

function selectPlace(place) {
    statusMessage('loading')
    run(() => forecast(place), data => {
        message = ''
        result = { name: placeName(place), data }
        render()
    }, statusMessage)
}

$('form').addEventListener('submit', event => {
    event.preventDefault()
    statusMessage('loading')
    run(() => cities($('#query').value, lang), matches => {
        if (!matches.length) return statusMessage('none')
        if (matches.length === 1) return selectPlace(matches[0])
        statusMessage('choose')
        for (const place of matches) {
            const button = document.createElement('button')
            button.textContent = placeName(place) + ' (' + place.latitude + ', ' + place.longitude + ')'
            button.onclick = () => selectPlace(place)
            $('#options').append(button)
        }
    }, statusMessage)
})

for (const id of ['en', 'ru']) {
    $('#' + id).onclick = () => {
        lang = id
        render()
    }
}
render()
