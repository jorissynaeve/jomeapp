// JomeApp: test -> web-build (PWA) -> deploy PocketBase (incl. PWA) op de Docker-host.
// Jenkins draait op dezelfde host als Docker. Vereist: de jenkins-gebruiker zit in de groep `docker`.
// Alle node-stappen draaien in wegwerpcontainers, zodat er geen Node op de host nodig is.
pipeline {
  agent any
  options { timestamps(); disableConcurrentBuilds(); buildDiscarder(logRotator(numToKeepStr: '10')) }

  stages {
    stage('Test: offline-kern') {
      steps {
        sh '''
          docker run --rm -v "$WORKSPACE/app:/work" -w /work node:24-alpine \
            sh -c "node --test src/core/model.test.ts"
        '''
      }
    }

    stage('Build: web (PWA)') {
      steps {
        // GEEN EXPO_PUBLIC_API_URL zetten: de webversie praat met dezelfde origin als waar ze geserveerd wordt.
        sh '''
          docker run --rm -v "$WORKSPACE/app:/work" -w /work node:24-alpine \
            sh -c "npm ci && npx tsc --noEmit && npx expo export --platform web"
          rm -rf backend/pb_public && mkdir -p backend/pb_public
          cp -r app/dist/. backend/pb_public/
        '''
      }
    }

    stage('Deploy') {
      when { branch 'main' }
      steps {
        sh '''
          cd backend
          docker compose -p jomeapp up -d --build
          for i in $(seq 1 30); do
            if docker exec jomeapp-pocketbase wget -q --spider http://127.0.0.1:8090/api/health; then echo "healthy"; exit 0; fi
            sleep 2
          done
          echo "PocketBase werd niet healthy"; docker logs --tail 50 jomeapp-pocketbase; exit 1
        '''
      }
    }
  }
}
