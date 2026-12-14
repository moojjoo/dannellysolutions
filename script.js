document.getElementById('year').textContent = new Date().getFullYear();

const contactForm = document.getElementById('contact-form');

if (contactForm) {
	const serviceField = contactForm.querySelector('#service-type');
	if (serviceField) {
		const requestedService = new URLSearchParams(window.location.search).get('service');
		if (requestedService === 'reputation' && Array.from(serviceField.options).some(option => option.value === 'Reputation management')) {
			serviceField.value = 'Reputation management';
		}
		if (requestedService === 'business-email' && Array.from(serviceField.options).some(option => option.value === 'Other')) {
			serviceField.value = 'Other';
			const summaryField = contactForm.querySelector('#project-summary');
			if (summaryField) {
				summaryField.placeholder = 'Business email setup: tell us your domain, how many users you need, and whether you have email to move.';
			}
		}
		for (const serviceLink of document.querySelectorAll('#services a[data-contact-service]')) {
			serviceLink.addEventListener('click', (event) => {
				if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
					return;
				}
				const value = serviceLink.dataset.contactService;
				if (Array.from(serviceField.options).some((option) => option.value === value)) {
					serviceField.value = value;
				}
			});
		}
	}

	const statusElement = document.getElementById('contact-status');
	const submitButton = contactForm.querySelector('button[type="submit"]');
	const startedAtField = document.getElementById('started-at');
	const companySiteField = document.getElementById('company-site');
	const endpoint = (contactForm.dataset.endpoint || '').trim();
	const endpointVersion = '20260626-2';
	const minSubmitMs = 4000;
	const turnstileWidget = document.getElementById('turnstile-widget');
	let cachedTurnstileToken = '';

	window.onTurnstileSuccess = (token) => {
		cachedTurnstileToken = String(token || '').trim();
	};

	window.onTurnstileExpired = () => {
		cachedTurnstileToken = '';
	};

	window.onTurnstileError = () => {
		cachedTurnstileToken = '';
	};

	if (startedAtField) {
		startedAtField.value = String(Date.now());
	}
	if (companySiteField) {
		companySiteField.value = '';
	}

	const setStatus = (message, state) => {
		if (!statusElement) {
			return;
		}
		statusElement.textContent = message;
		statusElement.classList.remove('is-error', 'is-success');
		if (state === 'error') {
			statusElement.classList.add('is-error');
		}
		if (state === 'success') {
			statusElement.classList.add('is-success');
		}
	};

	const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

	contactForm.addEventListener('submit', async (event) => {
		event.preventDefault();

		const formData = new FormData(contactForm);
		if (companySiteField) {
			companySiteField.value = '';
		}
		const tokenFromField = String(formData.get('cf-turnstile-response') || '').trim();
		const tokenFromApi =
			window.turnstile && typeof window.turnstile.getResponse === 'function'
				? String(window.turnstile.getResponse(turnstileWidget) || '').trim()
				: '';

		const payload = {
			fullName: String(formData.get('fullName') || '').trim(),
			workEmail: String(formData.get('workEmail') || '').trim(),
			companyName: String(formData.get('companyName') || '').trim(),
			serviceType: String(formData.get('serviceType') || '').trim(),
			timeline: String(formData.get('timeline') || '').trim(),
			budgetRange: String(formData.get('budgetRange') || '').trim(),
			projectSummary: String(formData.get('projectSummary') || '').trim(),
			contactPreference: String(formData.get('contactPreference') || '').trim(),
			startedAt: Number(formData.get('startedAt') || 0),
			companySite: '',
			turnstileToken: tokenFromField || tokenFromApi || cachedTurnstileToken,
		};

		const elapsedMs = Date.now() - payload.startedAt;
		if (!payload.startedAt || Number.isNaN(elapsedMs) || elapsedMs < minSubmitMs) {
			setStatus('Please wait a moment before submitting.', 'error');
			return;
		}

		if (!payload.fullName || payload.fullName.length < 2 || payload.fullName.length > 80) {
			setStatus('Enter your full name (2-80 characters).', 'error');
			return;
		}
		if (!payload.workEmail || payload.workEmail.length > 120 || !validEmail(payload.workEmail)) {
			setStatus('Enter a valid work email address.', 'error');
			return;
		}
		if (!payload.companyName || payload.companyName.length < 2 || payload.companyName.length > 100) {
			setStatus('Enter your company name (2-100 characters).', 'error');
			return;
		}
		if (!payload.serviceType) {
			setStatus('Select the service you need.', 'error');
			return;
		}
		if (!payload.timeline) {
			setStatus('Select your timeline.', 'error');
			return;
		}
		if (!payload.projectSummary || payload.projectSummary.length < 20 || payload.projectSummary.length > 1500) {
			setStatus('Project summary must be between 20 and 1500 characters.', 'error');
			return;
		}
		if (payload.contactPreference.length > 120) {
			setStatus('Contact preference must be 120 characters or less.', 'error');
			return;
		}

		if (!endpoint || endpoint.includes('REPLACE_WITH_LAMBDA_FUNCTION_URL')) {
			setStatus('Contact endpoint is not configured yet. Use the fallback email button for now.', 'error');
			return;
		}

		let requestUrl = endpoint;
		try {
			const endpointUrl = new URL(endpoint);
			endpointUrl.searchParams.set('v', endpointVersion);
			requestUrl = endpointUrl.toString();
		} catch {
			requestUrl = endpoint;
		}

		if (!payload.turnstileToken) {
			setStatus('Verification is required. Complete the human check, then submit.', 'error');
			return;
		}

		submitButton.disabled = true;
		contactForm.setAttribute('aria-busy', 'true');
		setStatus('Sending your request...', null);

		try {
			const response = await fetch(requestUrl, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify(payload),
			});
			const rawBody = await response.text();
			let responseData = null;
			if (rawBody) {
				try {
					responseData = JSON.parse(rawBody);
				} catch {
					responseData = null;
				}
			}

			if (!response.ok) {
				const serverMessage =
					responseData?.error ||
					responseData?.message ||
					(rawBody ? rawBody.trim() : '') ||
					`Request failed with status ${response.status}.`;
				throw new Error(serverMessage);
			}

			contactForm.reset();
			cachedTurnstileToken = '';
			if (startedAtField) {
				startedAtField.value = String(Date.now());
			}
			if (window.turnstile && typeof window.turnstile.reset === 'function') {
				window.turnstile.reset(turnstileWidget);
			}
			setStatus('Thanks. Your request was sent successfully. We will reply soon.', 'success');
		} catch (error) {
			const isNetworkError =
				error instanceof TypeError && /fetch|network/i.test(String(error?.message || ''));
			const fallbackMessage = isNetworkError
				? 'Network connection to the secure contact endpoint failed. Refresh the page and try again. If it persists, disable blockers/VPN for this site or use the email option.'
				: 'Unable to send right now. Try again shortly or use the direct email option.';
			setStatus(error?.message || fallbackMessage, 'error');
		} finally {
			submitButton.disabled = false;
			contactForm.removeAttribute('aria-busy');
		}
	});
}
